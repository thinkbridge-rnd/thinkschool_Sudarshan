import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router, UrlSerializer, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../app.routes';
import { apiInterceptors } from '../core/http';
import { QuoteUrlSerializer } from '../quotes/quote-url-serializer';

// Drives the real routes and interceptors. Responses exist only in these tests.
describe('quotes/:id route', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0); // the list lands on row 1
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: UrlSerializer, useClass: QuoteUrlSerializer },
        provideHttpClient(withInterceptors(apiInterceptors)),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    harness = await RouterTestingHarness.create();
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const url = () => TestBed.inject(Router).url;
  const text = () => harness.routeNativeElement!.querySelector('aside')!.textContent;
  const quote = (id: number) => ({ id, author: `A${id}`, text: `T${id}` });

  // Opens a page and answers the list request it makes.
  async function open(path: string): Promise<void> {
    await harness.navigateByUrl(path);
    http.expectOne((r) => r.url === '/api/quotes').flush([quote(1), quote(2)]);
    await settle();
  }

  async function settle(): Promise<void> {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  it.each(['/', '/unknown'])('redirects %s to the list with no quote open', async (path) => {
    await open(path);
    expect(url()).toBe('/quotes');
    expect(text()).toContain('Pick a quote');
  });

  it('opens a quote from the list without reloading the list', async () => {
    await open('/quotes');
    harness.routeNativeElement!.querySelector<HTMLElement>('a[href="/quotes/2"]')!.click();
    await vi.waitFor(() => expect(url()).toBe('/quotes/2'));
    harness.detectChanges();
    http.expectOne('/api/quotes/2').flush(quote(2));
    await settle();

    expect(text()).toContain('T2');
    expect(text()).not.toContain('Pick a quote');
    const selected = harness.routeNativeElement!.querySelectorAll('.card--selected');
    expect([...selected].map((a) => a.getAttribute('href'))).toEqual(['/quotes/2']);
  });

  it('cancels the older request when another quote is opened', async () => {
    await harness.navigateByUrl('/quotes/1');
    http.expectOne((r) => r.url === '/api/quotes').flush([]);
    const first = http.expectOne('/api/quotes/1');
    await harness.navigateByUrl('/quotes/2');
    expect(first.cancelled).toBe(true);
    http.expectOne('/api/quotes/2').flush(quote(2));
    await settle();
    expect(text()).toContain('T2');
  });

  it.each(['abc', '0', '-1', '1.5', '%20'])('rejects the id "%s" without a request', async (id) => {
    await open(`/quotes/${id}`); // http.verify() proves no details request
    expect(text()).toContain('Invalid quote link');
  });

  it.each(['12/extra', '12/a/b', '/12', '50%', '%E0%A4%A', '(12'])(
    'explains the malformed address /quotes/%s and links back to the list',
    async (rest) => {
      await open('/quotes/' + rest); // http.verify() proves no details request
      expect(url()).not.toBe('/quotes'); // not redirected
      expect(text()).toContain('Invalid quote link');

      harness.routeNativeElement!.querySelector<HTMLElement>('app-quote-detail a')!.click();
      await vi.waitFor(() => expect(url()).toBe('/quotes'));
      harness.detectChanges();
      expect(text()).toContain('Pick a quote');
    },
  );

  // Regression: ";id=2" (matrix) or "?id=2" (query) must never replace the
  // id in the path.
  describe('conflicting id parameters', () => {
    it.each(['1;id=2', '1;id=abc', '1;id=2?id=3', '1?id=2'])(
      'loads quote 1 for /quotes/%s',
      async (rest) => {
        await harness.navigateByUrl('/quotes/' + rest);
        http.expectOne((r) => r.url === '/api/quotes').flush([]);
        http.expectOne('/api/quotes/1').flush(quote(1));
        await settle();
        expect(text()).toContain('T1');
      },
    );

    it.each(['abc;id=2', 'abc?id=2', '1/extra;id=2', '1/extra?id=2'])(
      'keeps /quotes/%s invalid',
      async (rest) => {
        await open('/quotes/' + rest); // http.verify() proves no details request
        expect(text()).toContain('Invalid quote link');
      },
    );

    it('follows the path when only the path changes', async () => {
      await harness.navigateByUrl('/quotes/1;id=9');
      http.expectOne((r) => r.url === '/api/quotes').flush([]);
      http.expectOne('/api/quotes/1').flush(quote(1));
      await harness.navigateByUrl('/quotes/2;id=9');
      http.expectOne('/api/quotes/2').flush(quote(2));
      await settle();
      expect(text()).toContain('T2');
    });
  });

  it('says when the quote does not exist', async () => {
    await harness.navigateByUrl('/quotes/999');
    http.expectOne((r) => r.url === '/api/quotes').flush([]);
    http.expectOne('/api/quotes/999').flush(null, { status: 404, statusText: 'Not Found' });
    await settle();
    expect(text()).toContain('Quote #999 does not exist');
  });

  it('shows other failures and loads again on Try again', async () => {
    await harness.navigateByUrl('/quotes/1');
    http.expectOne((r) => r.url === '/api/quotes').flush([]);
    http.expectOne('/api/quotes/1').flush(null, { status: 403, statusText: 'Forbidden' });
    await settle();
    expect(text()).toContain('You do not have permission to do that.');

    harness.routeNativeElement!.querySelector<HTMLElement>('app-quote-detail button')!.click();
    harness.detectChanges();
    http.expectOne('/api/quotes/1').flush(quote(1));
    await settle();
    expect(text()).toContain('T1');
  });
});
