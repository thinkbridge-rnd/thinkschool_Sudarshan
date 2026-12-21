import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { BehaviorSubject, Subject, catchError, map, of, switchMap, tap } from 'rxjs';
import { QuoteDetailComponent } from '../quote-detail/quote-detail.component';
import { Quote } from './quote.model';
import { QuoteService, describeHttpError } from './quote.service';

// Outcome of one request, so stale requests never touch the signals.
type Result<T> = { data: T; error: null } | { data: null; error: string };

@Component({
  selector: 'app-quotes',
  imports: [QuoteDetailComponent],
  templateUrl: './quotes.component.html',
  styleUrl: './quotes.component.css',
})
export class QuotesComponent {
  private readonly quoteService = inject(QuoteService);
  readonly pageSize = 10;

  // List state.
  readonly quotes = signal<Quote[]>([]);
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly page = signal(1);

  // Search over the loaded page.
  readonly searchTerm = signal('');

  // Details state.
  readonly selectedId = signal<number | null>(null);
  readonly selectedQuote = signal<Quote | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);

  // Computed list of quotes filtered by the search term.
  readonly filteredQuotes = computed(() => {
    const term = this.searchTerm().trim().toLowerCase();
    const quotes = this.quotes();
    if (!term) {
      return quotes;
    }
    return quotes.filter(
      (q) => q.author.toLowerCase().includes(term) || q.text.toLowerCase().includes(term),
    );
  });

  // The API sends no total count, so a short page means it is the last one.
  readonly hasNextPage = computed(() => this.quotes().length === this.pageSize);

  private readonly page$ = new BehaviorSubject<number>(1);
  private readonly select$ = new Subject<number>();

  constructor() {
    // switchMap cancels the in-flight request when the page changes again,
    // so only the latest page can update the list signals.
    this.page$
      .pipe(
        tap(() => {
          this.listLoading.set(true);
          this.listError.set(null);
        }),
        switchMap((page) =>
          this.quoteService.getQuotes(page, this.pageSize).pipe(
            map((data): Result<Quote[]> => ({ data: data ?? [], error: null })),
            catchError((err: HttpErrorResponse) =>
              of<Result<Quote[]>>({ data: null, error: describeHttpError(err) }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.quotes.set(result.data ?? []);
        this.listError.set(result.error);
        this.listLoading.set(false);
      });

    // Selecting quotes quickly: switchMap unsubscribes from (and HttpClient
    // aborts) the previous details request, so an older, slower response
    // can never overwrite the details of the quote selected last.
    this.select$
      .pipe(
        tap(() => {
          this.detailLoading.set(true);
          this.detailError.set(null);
          this.selectedQuote.set(null);
        }),
        switchMap((id) =>
          this.quoteService.getQuote(id).pipe(
            map((data): Result<Quote | null> => ({ data: data ?? null, error: null })),
            catchError((err: HttpErrorResponse) =>
              // 404 is the empty case (no such quote), not a failure.
              of<Result<Quote | null>>(
                err.status === 404
                  ? { data: null, error: null }
                  : { data: null, error: describeHttpError(err) },
              ),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        this.selectedQuote.set(result.data);
        this.detailError.set(result.error);
        this.detailLoading.set(false);
      });

    // Logging only: never writes to a signal.
    effect(() => {
      const term = this.searchTerm();
      if (term) {
        console.log(`Search "${term}": ${this.filteredQuotes().length} match(es)`);
      }
    });
  }

  goToPage(page: number): void {
    if (!Number.isInteger(page) || page < 1) { // Ignore invalid page numbers.
      return;
    }

    this.page.set(page);
    this.page$.next(page);
  }

  select(id: number): void {
    this.selectedId.set(id);
    this.select$.next(id);
  }
}
