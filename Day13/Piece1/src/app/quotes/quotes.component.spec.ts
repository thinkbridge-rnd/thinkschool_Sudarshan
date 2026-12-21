import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { QuotesComponent } from './quotes.component';

describe('QuotesComponent', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [QuotesComponent],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads page 1 (size 10) and filters by author or text', () => {
    const component = TestBed.createComponent(QuotesComponent).componentInstance;

    // Test-only response: what the API would return for this request.
    http.expectOne('/api/quotes?page=1&size=10').flush([
      { id: 1, author: 'Ada', text: 'First' },
      { id: 2, author: 'Grace', text: 'Second ada' },
      { id: 3, author: 'Linus', text: 'Third' },
    ]);

    expect(component.filteredQuotes().length).toBe(3);
    component.searchTerm.set('ADA');
    expect(component.filteredQuotes().map((q) => q.id)).toEqual([1, 2]);
  });
});
