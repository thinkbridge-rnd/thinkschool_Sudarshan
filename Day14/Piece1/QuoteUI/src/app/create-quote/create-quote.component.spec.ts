import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authGuard } from '../auth/auth.guard';
import { authInterceptor } from '../auth/auth.interceptor';
import { AuthService } from '../auth/auth.service';
import { CreateQuoteComponent } from './create-quote.component';

// Tokens and responses below exist only in these tests.
describe('CreateQuoteComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let auth: AuthService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: 'quotes/new', component: CreateQuoteComponent, canActivate: [authGuard] },
          { path: 'login', children: [] },
        ]),
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    auth = TestBed.inject(AuthService);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    auth.logout();
  });

  function signIn(): void {
    auth.login({ email: 'writer@example.com', password: 'secret' }).subscribe();
    http
      .expectOne('/api/auth/login')
      .flush({ access_token: 'token-1', refresh_token: 'r', expires_in: 900 });
  }

  async function openPage(): Promise<HTMLElement> {
    await harness.navigateByUrl('/quotes/new');
    harness.detectChanges();
    return harness.routeNativeElement!;
  }

  function type(page: HTMLElement, id: string, value: string): void {
    const el = page.querySelector<HTMLInputElement | HTMLTextAreaElement>('#' + id)!;
    el.value = value;
    el.dispatchEvent(new Event('input'));
  }

  function submit(page: HTMLElement): void {
    page.querySelector('form')!.dispatchEvent(new Event('submit'));
    harness.detectChanges();
  }

  it('redirects to login with a returnUrl when no token is in memory', async () => {
    await harness.navigateByUrl('/quotes/new');
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fquotes%2Fnew');
  });

  it('blocks blank input, marks fields invalid and focuses the first one', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', '   ');
    submit(page);

    const author = page.querySelector('#author')!;
    expect(author.getAttribute('aria-invalid')).toBe('true');
    expect(page.querySelector('#text')!.getAttribute('aria-invalid')).toBe('true');
    expect(page.querySelector('#author-error')!.textContent).toContain("Enter the author's name");
    expect(document.activeElement).toBe(author);
    http.expectNone('/api/quotes');
  });

  it('rejects an author longer than 100 characters', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', 'a'.repeat(101));
    type(page, 'text', 'Words');
    submit(page);

    expect(page.querySelector('#author-error')!.textContent).toContain('at most 100');
    http.expectNone('/api/quotes');
  });

  it('posts trimmed values with the Bearer token and shows success', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', '  Ada  ');
    type(page, 'text', ' Hello ');
    submit(page);

    const req = http.expectOne('/api/quotes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ author: 'Ada', text: 'Hello' });
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    req.flush({ id: 7, author: 'Ada', text: 'Hello' }, { status: 201, statusText: 'Created' });
    harness.detectChanges();

    expect(page.querySelector('[role="status"]')!.textContent).toContain('Quote added');
    expect((page.querySelector('#author') as HTMLInputElement).value).toBe('');
  });

  it('shows 400 validation messages under their fields', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', 'Ada');
    type(page, 'text', 'Hello');
    submit(page);

    http
      .expectOne('/api/quotes')
      .flush(
        { errors: { text: ['Quote text is required.'] } },
        { status: 400, statusText: 'Bad Request' },
      );
    harness.detectChanges();

    expect(page.querySelector('#text-error')!.textContent).toContain('Quote text is required.');
    expect(document.activeElement).toBe(page.querySelector('#text'));
  });

  it('shows a permission message on 403', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', 'Ada');
    type(page, 'text', 'Hello');
    submit(page);

    http.expectOne('/api/quotes').flush(null, { status: 403, statusText: 'Forbidden' });
    harness.detectChanges();

    expect(page.querySelector('[role="alert"]')!.textContent).toContain('not allowed');
  });

  it('ends the session and goes to login on 401', async () => {
    signIn();
    const page = await openPage();
    type(page, 'author', 'Ada');
    type(page, 'text', 'Hello');
    submit(page);

    http.expectOne('/api/quotes').flush(null, { status: 401, statusText: 'Unauthorized' });
    await harness.fixture.whenStable();

    expect(auth.sessionExpired()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fquotes%2Fnew');
  });
});
