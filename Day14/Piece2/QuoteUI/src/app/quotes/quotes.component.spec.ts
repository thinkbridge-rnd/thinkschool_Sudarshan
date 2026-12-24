import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuotesComponent, RANDOM_ROW_MAX } from './quotes.component';

// Responses below exist only in these tests, to drive the component's states.
describe('QuotesComponent', () => {
  let http: HttpTestingController;
  let component: QuotesComponent;

  // Landing picks a random row; pin Math.random so the first row is row 1.
  // Math.random() = (row - 1) / RANDOM_ROW_MAX selects a given row.
  const pickRow = (row: number) => vi.spyOn(Math, 'random').mockReturnValue((row - 1) / RANDOM_ROW_MAX);
  const quotesFrom = (firstId: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({ id: firstId + i, author: 'A' + (firstId + i), text: 'T' + (firstId + i) }));

  beforeEach(() => {
    pickRow(1);
    TestBed.configureTestingModule({
      imports: [QuotesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    component = TestBed.createComponent(QuotesComponent).componentInstance;
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  const list = () => http.expectOne((r) => r.url === '/api/quotes');

  it('loads 10 quotes from the random landing row and filters by author or text', () => {
    const req = list();
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('size')).toBe('10');
    expect(component.listLoading()).toBe(true);
    req.flush([
      { id: 1, author: 'Ada', text: 'First' },
      { id: 2, author: 'Grace', text: 'Second ada' },
      { id: 3, author: 'Linus', text: 'Third' },
    ]);
    expect(component.listLoading()).toBe(false);
    component.searchTerm.set('ADA');
    expect(component.filteredQuotes().map((q) => q.id)).toEqual([1, 2]);
  });

  it('treats an empty page as empty, not as an error', () => {
    list().flush([]);
    expect(component.quotes()).toEqual([]);
    expect(component.listError()).toBeNull();
    expect(component.hasNextPage()).toBe(false);
  });

  it('reports a list failure in listError', () => {
    list().flush(null, { status: 500, statusText: 'Server Error' });
    expect(component.listError()).toContain('500');
    expect(component.listLoading()).toBe(false);
  });

  it('treats a 404 details response as not found, not as an error', () => {
    list().flush([]);
    component.select(42);
    http.expectOne('/api/quotes/42').flush(null, { status: 404, statusText: 'Not Found' });
    expect(component.selectedQuote()).toBeNull();
    expect(component.detailError()).toBeNull();
    expect(component.detailLoading()).toBe(false);
  });

  it('reports an unreachable API in detailError', () => {
    list().flush([]);
    component.select(1);
    http.expectOne('/api/quotes/1').error(new ProgressEvent('error'), { status: 0 });
    expect(component.detailError()).toContain('Cannot reach');
  });

  it('keeps only the last selected quote when selections overlap', () => {
    list().flush([]);
    component.select(1);
    const first = http.expectOne('/api/quotes/1');
    component.select(2);
    expect(first.cancelled).toBe(true); // switchMap dropped the stale request
    http.expectOne('/api/quotes/2').flush({ id: 2, author: 'Grace', text: 'Second' });
    expect(component.selectedQuote()?.id).toBe(2);
    expect(component.detailLoading()).toBe(false);
  });

  it('keeps only the latest range when list requests overlap', () => {
    const first = list();
    expect(first.request.params.get('page')).toBe('1');

    component.next();
    expect(first.cancelled).toBe(true);

    const second = list();
    expect(second.request.params.get('page')).toBe('2');
    second.flush(quotesFrom(11, 10));

    expect(component.offset()).toBe(10);
    expect(component.quotes()[0].id).toBe(11);
  });

  it('keeps the current quotes on screen while the next ones load', () => {
    list().flush(quotesFrom(1, 10));

    component.next();
    // Still loading: the old quotes stay (the template dims them) instead of
    // being replaced by skeletons, so the page does not jump.
    expect(component.listLoading()).toBe(true);
    expect(component.quotes()[0].id).toBe(1);

    list().flush(quotesFrom(11, 10));
    expect(component.listLoading()).toBe(false);
    expect(component.quotes()[0].id).toBe(11);
  });

  it('ignores invalid offsets', () => {
    list().flush([]);

    component.loadAt(-1);
    component.loadAt(1.5);

    expect(component.offset()).toBe(0);
  });

  it('lands on a random row and reads the two pages that cover it', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [QuotesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    pickRow(12345); // rows 12345..12354 = pages 1235 (from its 5th row) and 1236
    component = TestBed.createComponent(QuotesComponent).componentInstance;

    const reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['1235', '1236']);
    reqs[0].flush(quotesFrom(12341, 10));
    reqs[1].flush(quotesFrom(12351, 10));

    expect(component.offset()).toBe(12344);
    expect(component.quotes().map((q) => q.id)).toEqual(quotesFrom(12345, 10).map((q) => q.id));
  });

  it('shows the last 10 quotes when the range runs past the end of the table', () => {
    list().flush(quotesFrom(1, 10));
    component.loadAt(38995); // table ends at row 39003, so only 8 rows remain
    let reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['3900', '3901']);
    reqs[0].flush(quotesFrom(38991, 10));
    reqs[1].flush(quotesFrom(39001, 3));

    // The end is now known (row 39003): load rows 38994..39003.
    reqs = http.match((r) => r.url === '/api/quotes');
    expect(reqs.map((r) => r.request.params.get('page'))).toEqual(['3900', '3901']);
    reqs[0].flush(quotesFrom(38991, 10));
    reqs[1].flush(quotesFrom(39001, 3));

    expect(component.offset()).toBe(38993);
    expect(component.quotes().length).toBe(10);
    expect(component.quotes().at(-1)?.id).toBe(39003);
    expect(component.hasNextPage()).toBe(false);
  });

  it('shuffle reads one random row and the latest shuffle wins', () => {
    list().flush([]);
    pickRow(777);
    component.shuffle();
    const first = http.expectOne((r) => r.url === '/api/quotes' && r.params.get('size') === '1');
    expect(first.request.params.get('page')).toBe('777');

    pickRow(30001);
    component.shuffle();
    expect(first.cancelled).toBe(true);
    http.expectOne((r) => r.params.get('page') === '30001').flush(quotesFrom(30001, 1));

    expect(component.selectedQuote()?.id).toBe(30001);
    expect(component.selectedId()).toBe(30001);
    expect(component.hasDetail()).toBe(true);
  });
});
