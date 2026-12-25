import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuotesStore, RANDOM_ROW_MAX, SEARCH_DEBOUNCE_MS } from './quotes.store';

// Responses below exist only in these tests, to drive the store's states.
describe('QuotesStore', () => {
  let http: HttpTestingController;
  let store: QuotesStore;

  // Landing picks a random row; pin Math.random so the first row is row 1.
  // Math.random() = (row - 1) / RANDOM_ROW_MAX selects a given row.
  const pickRow = (row: number) => vi.spyOn(Math, 'random').mockReturnValue((row - 1) / RANDOM_ROW_MAX);
  const quotesFrom = (firstId: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: firstId + i, author: 'A' + (firstId + i), text: 'T' + (firstId + i) }));

  beforeEach(() => {
    pickRow(1);
    TestBed.configureTestingModule({
      providers: [QuotesStore, provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(QuotesStore);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const list = () => http.expectOne((r) => r.url === '/api/quotes');
  const ids = () => store.quotes().map((q) => q.id);
  const serverError = { status: 500, statusText: 'Server Error' };

  it('loads 10 quotes from the random landing row without a search', () => {
    const req = list();
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('10');
    expect(store.loading()).toBe(true);
    req.flush([
      { id: 1, author: 'Ada', text: 'First' },
      { id: 2, author: 'Grace', text: 'Second ada' },
      { id: 3, author: 'Linus', text: 'Third' },
    ]);
    expect(store.loading()).toBe(false);
    expect(req.request.params.has('search')).toBe(false); // browsing sends no search
  });

  describe('server-side search', () => {
    afterEach(() => vi.useRealTimers());

    // Type into the box, then let the debounce run out.
    function typeAndWait(value: string): void {
      store.onSearchInput(value);
      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
    }

    it('waits for a pause in typing, then searches all quotes from the first result', () => {
      vi.useFakeTimers();
      list().flush(quotesFrom(1, 10));

      store.onSearchInput('ad');
      store.onSearchInput('ada');
      expect(store.searchPending()).toBe(true);
      http.expectNone((r) => r.params.has('search')); // still debouncing

      vi.advanceTimersByTime(SEARCH_DEBOUNCE_MS);
      const req = list();
      expect(req.request.params.get('search')).toBe('ada');
      expect(req.request.params.get('page')).toBe('1');
      expect(req.request.params.get('size')).toBe('10');
      req.flush([{ id: 5, author: 'Ada', text: 'x' }]);

      expect(store.searchPending()).toBe(false);
      expect(store.isSearching()).toBe(true);
      expect(store.quotes().map((q) => q.id)).toEqual([5]);
      expect(store.hasNextPage()).toBe(false); // a short page is the last one
    });

    it('trims the term and ignores a change that is only whitespace', () => {
      vi.useFakeTimers();
      list().flush(quotesFrom(1, 10));

      typeAndWait('  love ');
      list().flush(quotesFrom(1, 10));
      expect(store.activeSearch()).toBe('love');

      typeAndWait('love   ');
      http.expectNone('/api/quotes');
    });

    it('searches at once on Enter and cancels the older search', () => {
      list().flush(quotesFrom(1, 10));

      store.applySearch('hope');
      const first = list();
      store.applySearch('hope and faith');
      expect(first.cancelled).toBe(true); // switchMap dropped the stale search
      const second = list();
      expect(second.request.params.get('search')).toBe('hope and faith');
    });

    it('pages through results with the search kept on each request', () => {
      list().flush(quotesFrom(1, 10));
      store.applySearch('ada');
      list().flush(quotesFrom(100, 10));
      expect(store.hasNextPage()).toBe(true);

      store.next();
      const page2 = list();
      expect(page2.request.params.get('search')).toBe('ada');
      expect(page2.request.params.get('page')).toBe('2');
      page2.flush(quotesFrom(200, 3));

      expect(store.offset()).toBe(10);
      expect(store.quotes().length).toBe(3); // not refilled to 10
      expect(store.hasNextPage()).toBe(false);
    });

    it('steps back when the results end exactly on a full page', () => {
      list().flush(quotesFrom(1, 10));
      store.applySearch('ada');
      list().flush(quotesFrom(100, 10));
      store.next();
      list().flush([]); // exactly 10 results in total

      const back = list();
      expect(back.request.params.get('page')).toBe('1');
      back.flush(quotesFrom(100, 10));
      expect(store.offset()).toBe(0);
      expect(store.hasNextPage()).toBe(false);
    });

    it('shows no matches as an empty result, not an error', () => {
      list().flush(quotesFrom(1, 10));
      store.applySearch('zzzz');
      list().flush([]);

      expect(store.quotes()).toEqual([]);
      expect(store.error()).toBeNull();
      expect(store.isSearching()).toBe(true);
    });

    it('retries the failed search, not the old browse page', () => {
      list().flush(quotesFrom(1, 10));
      store.applySearch('ada');
      list().flush(null, { status: 500, statusText: 'Server Error' });
      expect(store.error()).toBe('The server ran into a problem. Please try again in a moment.');

      store.retry();
      expect(list().request.params.get('search')).toBe('ada');
    });

    it('returns to the browse position when the search is cleared', () => {
      list().flush(quotesFrom(1, 10));
      store.next();
      list().flush(quotesFrom(11, 10));

      store.applySearch('ada');
      list().flush(quotesFrom(100, 10));

      store.applySearch('');
      const req = list();
      expect(req.request.params.has('search')).toBe(false);
      expect(req.request.params.get('page')).toBe('2');
      req.flush(quotesFrom(11, 10));
      expect(store.isSearching()).toBe(false);
      expect(store.offset()).toBe(10);
    });
  });

  it('treats an empty page as empty, not as an error', () => {
    list().flush([]);
    expect(store.quotes()).toEqual([]);
    expect(store.error()).toBeNull();
    expect(store.hasNextPage()).toBe(false);
  });

  it('reports a list failure in listError', () => {
    list().flush(null, { status: 500, statusText: 'Server Error' });
    expect(store.error()).toBe('The server ran into a problem. Please try again in a moment.');
    expect(store.loading()).toBe(false);
  });

  it('keeps only the latest range when list requests overlap', () => {
    const first = list();
    expect(first.request.params.get('page')).toBe('1');

    store.next();
    expect(first.cancelled).toBe(true);

    const second = list();
    expect(second.request.params.get('page')).toBe('2');
    second.flush(quotesFrom(11, 10));

    expect(store.offset()).toBe(10);
    expect(store.quotes()[0].id).toBe(11);
  });

  it('keeps the current quotes on screen while the next ones load', () => {
    list().flush(quotesFrom(1, 10));

    store.next();
    // Still loading: the old quotes stay (the template dims them) instead of
    // being replaced by skeletons, so the page does not jump.
    expect(store.loading()).toBe(true);
    expect(store.quotes()[0].id).toBe(1);

    list().flush(quotesFrom(11, 10));
    expect(store.loading()).toBe(false);
    expect(store.quotes()[0].id).toBe(11);
  });

  it('ignores invalid offsets', () => {
    list().flush([]);

    store.loadAt(-1);
    store.loadAt(1.5);

    expect(store.offset()).toBe(0);
  });

  it('lands on the random page that holds the row, with one request', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [QuotesStore, provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    pickRow(12345); // on page 1235: rows 12341..12350
    store = TestBed.inject(QuotesStore);

    const req = list();
    expect(req.request.params.get('page')).toBe('1235');
    req.flush(quotesFrom(12341, 10));
    expect(store.offset()).toBe(12340);

    // A range that starts mid-page still reads the two pages that cover it.
    store.loadAt(12344);
    const reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['1235', '1236']);
    reqs[0].flush(quotesFrom(12341, 10));
    reqs[1].flush(quotesFrom(12351, 10));

    expect(store.offset()).toBe(12344);
    expect(store.quotes().map((q) => q.id)).toEqual(quotesFrom(12345, 10).map((q) => q.id));
  });

  it('lands on the page index.html preloaded, but only the first time', () => {
    list().flush([]);
    (window as { landingQuotesPage?: number }).landingQuotesPage = 42;
    pickRow(12345);

    for (const page of ['42', '1235']) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [QuotesStore, provideHttpClient(), provideHttpClientTesting()],
      });
      http = TestBed.inject(HttpTestingController);
      store = TestBed.inject(QuotesStore);
      const req = list();
      // Must stay identical to the preloaded URL in index.html.
      expect(req.request.urlWithParams).toBe(`/api/quotes?page=${page}&size=10`);
      req.flush(quotesFrom(1, 10));
    }
  });

  it('shows the last 10 quotes when the range runs past the end of the table', () => {
    list().flush(quotesFrom(1, 10));
    store.loadAt(38995); // table ends at row 39003, so only 8 rows remain
    let reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['3900', '3901']);
    reqs[0].flush(quotesFrom(38991, 10));
    reqs[1].flush(quotesFrom(39001, 3));

    // The end is now known (row 39003): load rows 38994..39003.
    reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['3900', '3901']);
    reqs[0].flush(quotesFrom(38991, 10));
    reqs[1].flush(quotesFrom(39001, 3));

    expect(store.offset()).toBe(38993);
    expect(store.quotes().length).toBe(10);
    expect(store.quotes().at(-1)?.id).toBe(39003);
    expect(store.hasNextPage()).toBe(false);
  });

  // Regression: RANDOM_ROW_MAX is a guess, so the landing row can be far past
  // the end of a smaller table.
  describe('range far past the end of the table', () => {
    // Answers the open list requests and returns their page numbers.
    function answer(quotes: ReturnType<typeof quotesFrom>): (string | null)[] {
      const reqs = http.match((r) => r.url === '/api/quotes');
      reqs.forEach((r) => r.flush(quotes));
      return reqs.map((r) => r.request.params.get('page'));
    }

    it('falls back to the first page when browsing', () => {
      list().flush(quotesFrom(1, 10));
      store.loadAt(5000);
      expect(answer([])).toEqual(['501']); // requested range
      expect(answer([])).toEqual(['500']); // fallback: the 10 rows before it
      expect(store.loading()).toBe(true);
      expect(answer(quotesFrom(1, 10))).toEqual(['1']);

      expect(ids()).toEqual(quotesFrom(1, 10).map((q) => q.id));
      expect(store.offset()).toBe(0);
      expect(store.hasNextPage()).toBe(true); // page 2 may exist
      expect(store.loading()).toBe(false);
    });

    it('shows an empty table as empty, without asking again', () => {
      list().flush(quotesFrom(1, 10));
      store.loadAt(5000);
      answer([]);
      answer([]);
      expect(answer([])).toEqual(['1']);

      expect(store.quotes()).toEqual([]);
      expect(store.offset()).toBe(0);
      expect(store.error()).toBeNull();
      expect(store.loading()).toBe(false); // http.verify(): nothing else was sent
    });

    it('keeps an empty search empty', () => {
      list().flush(quotesFrom(1, 10));
      store.applySearch('zzzz');
      expect(answer([])).toEqual(['1']);
      expect(store.quotes()).toEqual([]);

      store.loadAt(5000);
      expect(answer([])).toEqual(['501']);
      expect(answer([])).toEqual(['500']);
      expect(store.quotes()).toEqual([]); // no first-page fallback
      expect(store.isSearching()).toBe(true);
      expect(store.loading()).toBe(false);
    });
  });

  describe('error state', () => {
    it('clears the old quotes on failure and recovers on retry', () => {
      list().flush(quotesFrom(1, 10));
      store.next();
      list().flush(null, serverError);
      expect(store.quotes()).toEqual([]);
      expect(store.error()).toContain('The server ran into a problem');
      expect(store.hasNextPage()).toBe(false);

      store.retry();
      expect(store.error()).toBeNull(); // cleared as soon as loading starts
      expect(store.loading()).toBe(true);
      const again = list();
      expect(again.request.params.get('page')).toBe('2'); // the page that failed
      again.flush(quotesFrom(11, 10));
      expect(ids()[0]).toBe(11);
      expect(store.loading()).toBe(false);
    });

    it('fails as a whole when one of the two pages of a range fails', () => {
      list().flush(quotesFrom(1, 10));
      store.loadAt(5); // rows 6..15: pages 1 and 2
      const [first, second] = http.match((r) => r.url === '/api/quotes');
      first.flush(quotesFrom(1, 10));
      expect(store.loading()).toBe(true); // still waiting for page 2
      second.flush(null, serverError);
      expect(store.quotes()).toEqual([]);
      expect(store.error()).not.toBeNull();
      expect(store.loading()).toBe(false);
    });
  });

  describe('concurrent updates', () => {
    it('stays loading until the latest of several quick requests answers', () => {
      list().flush(quotesFrom(1, 10));
      store.loadAt(10);
      const a = list();
      store.loadAt(20);
      const b = list();
      store.loadAt(30);
      const c = list();
      expect([a.cancelled, b.cancelled, c.cancelled]).toEqual([true, true, false]);
      expect(store.loading()).toBe(true);
      expect(ids()[0]).toBe(1); // nothing stale was shown

      c.flush(quotesFrom(31, 10));
      expect(store.offset()).toBe(30);
      expect(ids()[0]).toBe(31);
      expect(store.loading()).toBe(false);
    });

    it('cancels both requests of a range that spans two pages', () => {
      list().flush(quotesFrom(1, 10));
      store.loadAt(5);
      const [first, second] = http.match((r) => r.url === '/api/quotes');
      first.flush(quotesFrom(1, 10)); // half of the old range had arrived
      store.loadAt(20);
      expect(second.cancelled).toBe(true);
      list().flush(quotesFrom(21, 10));
      expect(ids()).toEqual(quotesFrom(21, 10).map((q) => q.id));
    });

    it('a search replaces a page that is still loading', () => {
      list().flush(quotesFrom(1, 10));
      store.next();
      const page = list();
      store.applySearch('ada');
      expect(page.cancelled).toBe(true);
      list().flush(quotesFrom(100, 2));
      expect(ids()).toEqual([100, 101]);
      expect(store.offset()).toBe(0);
    });

    it('cancels the request in flight when the store is destroyed', () => {
      const req = list();
      TestBed.resetTestingModule();
      expect(req.cancelled).toBe(true);
    });
  });
});
