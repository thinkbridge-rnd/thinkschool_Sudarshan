import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { authInterceptor } from './auth.interceptor';
import { AuthService } from './auth.service';

// Tokens and responses below exist only in these tests.
describe('AuthService and authInterceptor', () => {
  let http: HttpTestingController;
  let client: HttpClient;
  let auth: AuthService;
  // Mock timers for token expiration tests.
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
    auth = TestBed.inject(AuthService);
  });
  // Clean up after each test.
  afterEach(() => {
    http.verify();
    auth.logout();
    vi.useRealTimers();
  });
  // Helper function to sign in with a mock token.
  function signIn(token = 'token-1', expiresIn = 900): void {
    auth.login({ email: 'reader@example.com', password: 'secret' }).subscribe();
    const req = http.expectOne('/api/auth/login');
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ access_token: token, refresh_token: 'r', expires_in: expiresIn });
  }
  // Tests start here.
  it('sends no token before sign-in', () => {
    client.get('/api/quotes').subscribe();
    expect(http.expectOne('/api/quotes').request.headers.has('Authorization')).toBe(false);
  });
  // Test that the token is not sent before sign-in.
  it('attaches the Bearer token to QuotesAPI requests only', () => {
    signIn();
    expect(auth.isAuthenticated()).toBe(true);
    expect(auth.userEmail()).toBe('reader@example.com');

    client.get('/api/collections').subscribe();
    expect(http.expectOne('/api/collections').request.headers.get('Authorization')).toBe(
      'Bearer token-1',
    );
    // The token should not be sent to external URLs.
    client.get('https://example.com/data').subscribe();
    expect(http.expectOne('https://example.com/data').request.headers.has('Authorization')).toBe(
      false,
    );
  });
  // Test that the session ends when the API rejects the token with 401.
  it('ends the session as expired when the API rejects the token with 401', () => {
    signIn();
    client.get('/api/collections').subscribe({ error: () => undefined });
    http.expectOne('/api/collections').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.sessionExpired()).toBe(true);
  });
  // Test that the session expires when the token lifetime ends.
  it('expires the session when the token lifetime ends', () => {
    vi.useFakeTimers();
    signIn('token-1', 60);
    vi.advanceTimersByTime(60_000);

    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.sessionExpired()).toBe(true);
  });

  // Test that logout clears the session without marking it expired.
  it('logout clears the session without marking it expired', () => {
    signIn();
    auth.logout();

    expect(auth.isAuthenticated()).toBe(false);
    expect(auth.sessionExpired()).toBe(false);
    client.get('/api/quotes').subscribe();
    expect(http.expectOne('/api/quotes').request.headers.has('Authorization')).toBe(false);
  });
});
