import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuotesComponent } from './quotes.component';

// Responses below exist only in these tests, to drive the component's states.
describe('QuotesComponent', () => {
  let http: HttpTestingController;
  let component: QuotesComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [QuotesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    component = TestBed.createComponent(QuotesComponent).componentInstance;
  });

  afterEach(() => http.verify());

  const list = () => http.expectOne((r) => r.url === '/api/quotes');

  it('loads page 1 (size 10) and filters by author or text', () => {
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

    it('keeps only the latest page when page requests overlap', () => {
    const first = list();
    expect(first.request.params.get('page')).toBe('1');

    component.goToPage(2);
    expect(first.cancelled).toBe(true);

    const second = list();
    expect(second.request.params.get('page')).toBe('2');
    second.flush([{ id: 20, author: 'Page 2', text: 'Latest' }]);

    expect(component.page()).toBe(2);
    expect(component.quotes().map((quote) => quote.id)).toEqual([20]);
  });

  it('ignores invalid page numbers', () => {
    list().flush([]);

    component.goToPage(0);
    component.goToPage(-1);

    expect(component.page()).toBe(1);
  });
});
