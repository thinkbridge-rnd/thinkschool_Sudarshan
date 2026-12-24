import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { authGuard } from '../auth/auth.guard';
import { apiInterceptors } from '../core/http';
import { AuthService } from '../auth/auth.service';
import { CreateQuoteComponent } from './create-quote.component';

// The ValidationProblemDetails shape QuotesApi sends (verified by the
// backend characterization tests).
function validationProblem(errors: Record<string, string[]>) {
  return {
    type: 'https://tools.ietf.org/html/rfc9110#section-15.5.1',
    title: 'One or more validation errors occurred.',
    status: 400,
    errors,
  };
}

// Tokens and responses below exist only in these tests.
describe('CreateQuoteComponent (Signal Forms)', () => {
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

  function signIn(): void {
    auth.login({ email: 'writer@example.com', password: 'secret' }).subscribe();
    http
      .expectOne('/api/auth/login')
      .flush({ access_token: 'token-1', refresh_token: 'r', expires_in: 900 });
  }

  let page: HTMLElement;
  let component: CreateQuoteComponent;

  async function openPage(): Promise<void> {
    signIn();
    component = await harness.navigateByUrl('/quotes/new', CreateQuoteComponent);
    harness.detectChanges();
    page = harness.routeNativeElement!;
  }

  const el = (selector: string) => page.querySelector<HTMLElement>(selector);
  const author = () => component.quoteForm.author();
  const text = () => component.quoteForm.text();

  function type(id: 'author' | 'text', value: string): void {
    const input = el('#' + id) as HTMLInputElement | HTMLTextAreaElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    harness.detectChanges();
  }

  function blur(id: 'author' | 'text'): void {
    el('#' + id)!.dispatchEvent(new Event('blur'));
    harness.detectChanges();
  }

  function submit(): void {
    el('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    harness.detectChanges();
  }

  // submit() awaits the action, so let its promise chain finish.
  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    harness.detectChanges();
  }

  async function fillAndSubmit(): Promise<void> {
    await openPage();
    type('author', 'Ada');
    type('text', 'Hello');
    submit();
  }

  it('redirects to login with a returnUrl when no token is in memory', async () => {
    await harness.navigateByUrl('/quotes/new');
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fquotes%2Fnew');
  });

  it('starts pristine and untouched, with no errors shown', async () => {
    await openPage();

    expect(author().dirty()).toBe(false); // pristine
    expect(author().touched()).toBe(false); // untouched
    expect(component.quoteForm().invalid()).toBe(true); // empty is invalid...
    expect(el('#author-error')).toBeNull(); // ...but not shown yet
    expect(el('#author')!.getAttribute('aria-invalid')).toBe('false');
  });

  it('becomes dirty on input and shows errors only once touched', async () => {
    await openPage();
    type('author', '   ');

    expect(author().dirty()).toBe(true);
    expect(author().touched()).toBe(false);
    expect(el('#author-error')).toBeNull();
    expect(text().dirty()).toBe(false); // other fields stay pristine

    blur('author');
    expect(author().touched()).toBe(true);
    expect(el('#author-error')!.textContent).toContain("Enter the author's name.");
    expect(el('#author')!.getAttribute('aria-invalid')).toBe('true');
  });

  it('on an invalid submit, touches every field, focuses the first and sends nothing', async () => {
    await openPage();
    type('text', 'Words');
    submit();
    await settle();

    expect(author().touched()).toBe(true);
    expect(text().touched()).toBe(true);
    expect(el('#author-error')!.textContent).toContain("Enter the author's name.");
    expect(el('#text-error')).toBeNull();
    expect(document.activeElement).toBe(el('#author'));
    http.expectNone('/api/quotes');
  });

  it('rejects an author longer than 100 characters after trimming', async () => {
    await openPage();
    type('author', ` ${'a'.repeat(100)} `);
    expect(author().valid()).toBe(true);

    type('author', 'a'.repeat(101));
    blur('author');
    expect(el('#author-error')!.textContent).toContain('at most 100');
  });

  it('on success, posts trimmed values with the token, then resets the form', async () => {
    await openPage();
    type('author', '  Ada  ');
    type('text', ' Hello ');
    submit();

    const req = http.expectOne('/api/quotes');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ author: 'Ada', text: 'Hello' });
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-1');
    expect(component.quoteForm().submitting()).toBe(true);
    expect((el('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);

    req.flush({ id: 7, author: 'Ada', text: 'Hello' }, { status: 201, statusText: 'Created' });
    await settle();

    expect(el('[role="status"]')!.textContent).toContain('Quote added');
    expect(component.quoteForm().submitting()).toBe(false);
    // Reset: empty values, pristine, untouched, so no errors are shown.
    expect((el('#author') as HTMLInputElement).value).toBe('');
    expect(author().dirty()).toBe(false);
    expect(author().touched()).toBe(false);
    expect(text().touched()).toBe(false);
    expect(el('#author-error')).toBeNull();
    expect(el('#text-error')).toBeNull();
    expect(document.activeElement).toBe(el('#author'));
  });

  it('shows 400 errors under their field and clears them when the field is edited', async () => {
    await fillAndSubmit();
    http
      .expectOne('/api/quotes')
      .flush(validationProblem({ text: ['Quote text is required.'] }), {
        status: 400,
        statusText: 'Bad Request',
      });
    await settle();

    expect(el('#text-error')!.textContent).toContain('Quote text is required.');
    expect(el('#text')!.getAttribute('aria-invalid')).toBe('true');
    expect(el('[role="alert"]')!.textContent).toContain('Please fix the highlighted fields.');
    expect(document.activeElement).toBe(el('#text'));

    type('text', 'Hello again');
    expect(el('#text-error')).toBeNull();
  });

  it('keeps 400 messages for fields the form does not have, and maps PascalCase keys', async () => {
    await fillAndSubmit();
    http
      .expectOne('/api/quotes')
      .flush(
        validationProblem({ Author: ['Author is taken.'], source: ['Source is required.'] }),
        { status: 400, statusText: 'Bad Request' },
      );
    await settle();

    expect(el('#author-error')!.textContent).toContain('Author is taken.');
    const alert = el('[role="alert"]')!.textContent!;
    expect(alert).toContain('Please fix the highlighted fields.');
    expect(alert).toContain('Source is required.');
  });

  it('shows the server messages when a 400 has no field this form knows', async () => {
    await fillAndSubmit();
    http
      .expectOne('/api/quotes')
      .flush(validationProblem({ source: ['Source is required.'] }), {
        status: 400,
        statusText: 'Bad Request',
      });
    await settle();

    expect(el('[role="alert"]')!.textContent).toContain('Source is required.');
    expect(el('#author-error')).toBeNull();
  });

  it('shows a readable message when the API is unreachable', async () => {
    await fillAndSubmit();
    http.expectOne('/api/quotes').error(new ProgressEvent('error'), { status: 0 });
    await settle();

    expect(el('[role="alert"]')!.textContent).toContain('Cannot reach the Quotes API');
    expect(author().value()).toBe('Ada');
  });

  it('on 403, shows a permission message and keeps the input for a retry', async () => {
    await fillAndSubmit();
    http.expectOne('/api/quotes').flush(null, { status: 403, statusText: 'Forbidden' });
    await settle();

    expect(el('[role="alert"]')!.textContent).toContain('not allowed');
    expect(author().value()).toBe('Ada');
    expect(author().dirty()).toBe(true);

    // The form is still valid, so the same values can be sent again.
    submit();
    http.expectOne('/api/quotes').flush({ id: 8, author: 'Ada', text: 'Hello' });
    await settle();
    expect(el('[role="status"]')!.textContent).toContain('Quote added');
  });

  it('on 500, shows a server error and keeps the input', async () => {
    await fillAndSubmit();
    http.expectOne('/api/quotes').flush(null, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(el('[role="alert"]')!.textContent).toContain('could not save');
    expect((el('#text') as HTMLTextAreaElement).value).toBe('Hello');
  });

  it('on 401, ends the session and goes to login', async () => {
    await fillAndSubmit();
    http.expectOne('/api/quotes').flush(null, { status: 401, statusText: 'Unauthorized' });
    await settle();
    await harness.fixture.whenStable();

    expect(auth.sessionExpired()).toBe(true);
    expect(TestBed.inject(Router).url).toBe('/login?returnUrl=%2Fquotes%2Fnew');
  });
});
