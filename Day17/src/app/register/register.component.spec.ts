import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { AuthService } from '../auth/auth.service';
import { apiInterceptors } from '../core/http';
import { LoginComponent } from '../login/login.component';
import { RegisterComponent } from './register.component';

const EMAIL = 'new@example.com';
const PASSWORD = 'P@ssw0rd!';

// Accounts, tokens and responses below exist only in these tests.
describe('RegisterComponent', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;
  let auth: AuthService;
  let page: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', pathMatch: 'full', children: [] },
          { path: 'quotes/new', children: [] },
          { path: 'register', component: RegisterComponent },
          { path: 'login', component: LoginComponent },
        ]),
        provideHttpClient(withInterceptors(apiInterceptors)),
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

  async function openPage(url = '/register'): Promise<void> {
    await harness.navigateByUrl(url, RegisterComponent);
    harness.detectChanges();
    page = harness.routeNativeElement!;
  }

  const el = (selector: string) => page.querySelector<HTMLElement>(selector);
  const errorOf = (id: string) => el(`#${id}-error`)?.textContent?.trim();
  const url = () => TestBed.inject(Router).url;

  function type(id: string, value: string): void {
    const input = el('#' + id) as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  function submit(): void {
    el('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    harness.detectChanges();
  }

  function fillAndSubmit(): void {
    type('email', EMAIL);
    type('password', PASSWORD);
    type('confirm-password', PASSWORD);
    submit();
  }

  // submit() awaits the action, so let its promise chain finish.
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  }

  const registerRequest = () => http.expectOne('/api/auth/register');
  const created = () =>
    registerRequest().flush({ id: 7, email: EMAIL }, { status: 201, statusText: 'Created' });
  const signedIn = () =>
    http
      .expectOne('/api/auth/login')
      .flush({ access_token: 'token-1', refresh_token: 'r', expires_in: 900 });

  it('registers, signs in with the same credentials and goes home', async () => {
    await openPage();
    fillAndSubmit();
    expect((el('button[type=submit]') as HTMLButtonElement).disabled).toBe(true);

    const register = registerRequest();
    expect(register.request.method).toBe('POST');
    // confirmPassword stays in the browser.
    expect(register.request.body).toEqual({ email: EMAIL, password: PASSWORD });
    register.flush({ id: 7, email: EMAIL }, { status: 201, statusText: 'Created' });

    const login = http.expectOne('/api/auth/login');
    expect(login.request.body).toEqual({ email: EMAIL, password: PASSWORD });
    login.flush({ access_token: 'token-1', refresh_token: 'r', expires_in: 900 });
    await settle();

    expect(auth.userEmail()).toBe(EMAIL);
    expect(url()).toBe('/');
  });

  it('returns to the page the user came for, but never to another site', async () => {
    await openPage('/register?returnUrl=%2Fquotes%2Fnew');
    fillAndSubmit();
    created();
    signedIn();
    await settle();
    expect(url()).toBe('/quotes/new');

    auth.logout();
    await openPage('/register?returnUrl=%2F%2Fevil.com');
    fillAndSubmit();
    created();
    signedIn();
    await settle();
    expect(url()).toBe('/');
  });

  it('sends the user to sign in when the account exists but sign-in failed', async () => {
    await openPage('/register?returnUrl=%2Fquotes%2Fnew');
    fillAndSubmit();
    created();
    http
      .expectOne('/api/auth/login')
      .flush(null, { status: 500, statusText: 'Internal Server Error' });
    await settle();

    expect(url()).toBe('/login?returnUrl=%2Fquotes%2Fnew');
    const login = harness.routeNativeElement!;
    expect(login.querySelector('.alert--success')?.textContent).toContain('account was created');
    expect(login.querySelector<HTMLInputElement>('#email')?.value).toBe(EMAIL);
  });

  it('sends nothing and shows every error when the form is empty', async () => {
    await openPage();
    expect(el('.error-text')).toBeNull();
    submit();
    await settle();

    expect(errorOf('email')).toBe('Enter your email address.');
    expect(errorOf('password')).toBe('Enter a password.');
    expect(errorOf('confirm-password')).toBe('Enter the password again.');
  });

  it.each(['plainaddress', 'user@example', 'user@@example.com', 'a..b@example.com'])(
    'rejects the email %s',
    async (value) => {
      await openPage();
      type('email', value);
      expect(errorOf('email')).toContain('valid email address');
    },
  );

  it('limits the email to 254 characters', async () => {
    await openPage();
    type('email', 'a'.repeat(243) + '@example.com');
    expect(errorOf('email')).toBe('Email must be at most 254 characters.');
  });

  it('applies the password rules: 8 characters, not blank, at most 72 bytes', async () => {
    await openPage();
    type('password', 'Seven7!');
    expect(errorOf('password')).toBe('Password must be at least 8 characters.');
    type('password', ' '.repeat(8));
    expect(errorOf('password')).toBe('Enter a password.');
    type('password', 'Eight8!x');
    expect(errorOf('password')).toBeUndefined();
    type('password', 'a'.repeat(72));
    expect(errorOf('password')).toBeUndefined();
    type('password', 'a'.repeat(73));
    expect(errorOf('password')).toContain('too long');
    type('password', 'é'.repeat(37)); // 37 characters, 74 bytes
    expect(errorOf('password')).toContain('too long');
  });

  it('checks the confirmation again when either password changes', async () => {
    await openPage();
    type('password', PASSWORD);
    type('confirm-password', PASSWORD);
    expect(errorOf('confirm-password')).toBeUndefined();
    type('password', PASSWORD + '2');
    expect(errorOf('confirm-password')).toBe('Passwords do not match.');
  });

  it('shows a taken email on the field until the email is changed', async () => {
    await openPage();
    fillAndSubmit();
    registerRequest().flush(JSON.stringify('A user with this email already exists.'), {
      status: 409,
      statusText: 'Conflict',
    });
    await settle();

    expect(errorOf('email')).toContain('already exists');
    expect(auth.isAuthenticated()).toBe(false);

    type('email', 'other@example.com');
    expect(errorOf('email')).toBeUndefined();
  });

  it('shows a server failure above the form and allows another try', async () => {
    await openPage();
    fillAndSubmit();
    registerRequest().flush(null, { status: 500, statusText: 'Internal Server Error' });
    await settle();
    expect(el('.alert--error')?.textContent).toContain('could not create your account');

    submit();
    expect(el('.alert--error')).toBeNull();
    created();
    signedIn();
    await settle();
    expect(url()).toBe('/');
  });

  it('cancels the request when the user leaves the page', async () => {
    await openPage();
    fillAndSubmit();
    const register = registerRequest();
    await harness.navigateByUrl('/login');
    await settle();

    expect(register.cancelled).toBe(true);
    expect(url()).toBe('/login');
  });
});
