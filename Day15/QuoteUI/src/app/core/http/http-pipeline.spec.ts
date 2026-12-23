import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpContext, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AuthService } from '../../auth/auth.service';
import { AppError, MAX_RETRIES, RETRY_POLICY, apiInterceptors, retryDelayMs } from '.';

// The real interceptor chain (error -> retry -> auth), as in app.config.ts.
// Tokens and responses exist only in these tests.
describe('API HTTP pipeline', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let auth: AuthService;

  beforeEach(() => {
    vi.useFakeTimers();
    // random() = 0 -> the shortest jittered delays: 250 ms, then 500 ms.
    vi.spyOn(Math, 'random').mockReturnValue(0);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(withInterceptors(apiInterceptors)), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
  });

  afterEach(() => {
    http.verify();
    auth.logout();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const quotes = () => http.expectOne('/api/quotes');
  const fail = (status: number, headers: Record<string, string> = {}) =>
    quotes().flush(null, { status, statusText: 'Error', headers });

  // Subscribes and records what arrives.
  function get(context?: HttpContext) {
    const result: { value?: unknown; error?: unknown } = {};
    const sub = client.get('/api/quotes', { context }).subscribe({
      next: (value) => (result.value = value),
      error: (error) => (result.error = error),
    });
    return { result, sub };
  }

  function signIn(token = 'token-1'): void {
    auth.login({ email: 'reader@example.com', password: 'secret' }).subscribe();
    http.expectOne('/api/auth/login').flush({ access_token: token, refresh_token: 'r', expires_in: 900 });
  }

  // ---------- retry with exponential backoff ----------

  it('retries a transient GET failure with growing delays, then succeeds', () => {
    const { result } = get();
    fail(503);

    vi.advanceTimersByTime(249);
    http.expectNone('/api/quotes'); // still backing off
    vi.advanceTimersByTime(1);
    fail(503); // retry 1, after 250 ms

    vi.advanceTimersByTime(499);
    http.expectNone('/api/quotes');
    vi.advanceTimersByTime(1);
    quotes().flush([{ id: 1, author: 'Ada', text: 'Hi' }]); // retry 2, after 500 ms

    expect(result.error).toBeUndefined();
    expect(result.value).toEqual([{ id: 1, author: 'Ada', text: 'Hi' }]);
  });

  it('gives up after the retry limit and reports one AppError', () => {
    const { result } = get();
    fail(503);
    vi.advanceTimersByTime(250);
    fail(503);
    vi.advanceTimersByTime(500);
    fail(503);

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes'); // exactly 1 + maxRetries attempts
    expect(RETRY_POLICY.maxRetries).toBe(2);
    expect(result.error).toBeInstanceOf(AppError);
    expect((result.error as AppError).kind).toBe('server');
  });

  it.each([0, 408, 429, 500, 502, 504])('retries status %i', (status) => {
    get();
    fail(status);
    vi.advanceTimersByTime(250);
    quotes().flush([]);
  });

  it.each([400, 401, 403, 404, 409, 501])('does not retry status %i', (status) => {
    const { result } = get();
    fail(status);

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes');
    expect((result.error as AppError).status).toBe(status);
  });

  it('never retries a POST, so a quote cannot be saved twice', () => {
    let error: unknown;
    client.post('/api/quotes', { author: 'Ada', text: 'Hi' }).subscribe({ error: (e) => (error = e) });
    quotes().flush(null, { status: 503, statusText: 'Unavailable' });

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes');
    expect((error as AppError).kind).toBe('server');
  });

  it('waits for Retry-After when it is short, and gives up when it is too long', () => {
    get();
    fail(429, { 'Retry-After': '2' });
    vi.advanceTimersByTime(1999);
    http.expectNone('/api/quotes');
    vi.advanceTimersByTime(1);
    fail(503, { 'Retry-After': '30' }); // 30 s > maxDelayMs: stop now

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes');
  });

  it('sends no stale retry once the caller unsubscribes during the backoff', () => {
    const { sub } = get();
    fail(503);
    sub.unsubscribe(); // e.g. switchMap moved on to a newer search

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes');
  });

  it('can be turned off per request with the MAX_RETRIES context token', () => {
    const { result } = get(new HttpContext().set(MAX_RETRIES, 0));
    fail(503);

    vi.advanceTimersByTime(60_000);
    http.expectNone('/api/quotes');
    expect(result.error).toBeInstanceOf(AppError);
  });

  it('keeps each delay within its jitter range and under the cap', () => {
    expect(retryDelayMs(1, () => 0)).toBe(250);
    expect(retryDelayMs(1, () => 1)).toBe(500);
    expect(retryDelayMs(2, () => 0)).toBe(500);
    expect(retryDelayMs(2, () => 1)).toBe(1000);
    expect(retryDelayMs(10, () => 1)).toBe(RETRY_POLICY.maxDelayMs);
  });

  // ---------- interceptor order ----------

  it('runs auth again on every attempt, so a retry uses the current token', () => {
    signIn('token-1');
    get();
    const first = quotes();
    expect(first.request.headers.get('Authorization')).toBe('Bearer token-1');
    first.flush(null, { status: 503, statusText: 'Unavailable' });

    auth.logout(); // session ends during the backoff
    vi.advanceTimersByTime(250);
    const retry = quotes();
    expect(retry.request.headers.has('Authorization')).toBe(false);
    retry.flush([]);
  });

  it('lets auth see the raw 401 (session ends) while the caller gets an AppError', () => {
    signIn();
    let error: unknown;
    client.get('/api/collections').subscribe({ error: (e) => (error = e) });
    http.expectOne('/api/collections').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(auth.sessionExpired()).toBe(true);
    expect((error as AppError).kind).toBe('unauthorized');
  });

  it('delivers ValidationProblemDetails as an AppError with its field errors', () => {
    const { result } = get();
    quotes().flush(
      {
        type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
        title: 'One or more validation errors occurred.',
        status: 400,
        errors: { page: ['Page must be at least 1.'] },
      },
      { status: 400, statusText: 'Bad Request' },
    );

    const error = result.error as AppError;
    expect(error.kind).toBe('validation');
    expect(error.fieldErrors).toEqual({ page: ['Page must be at least 1.'] });
    expect(error.message).toBe('Page must be at least 1.');
  });
});
