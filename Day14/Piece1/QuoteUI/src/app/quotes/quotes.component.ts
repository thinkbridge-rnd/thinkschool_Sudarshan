import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, catchError, forkJoin, map, of, switchMap, tap } from 'rxjs';
import { QuoteDetailComponent } from '../quote-detail/quote-detail.component';
import { Quote } from './quote.model';
import { QuoteService, describeHttpError } from './quote.service';

// Outcome of one request, so stale requests never touch the signals.
type Result<T> = { data: T; error: null } | { data: null; error: string };

// One loaded slice of the table: its quotes, the 0-based row offset of the
// first one, and whether it ends at the last row.
interface Range {
  quotes: Quote[];
  offset: number;
  isLast: boolean;
}
  
// What the details panel should load: a chosen quote, or a random one.
type DetailRequest = { kind: 'id'; id: number } | { kind: 'random' };

// Approximate number of rows in the Quotes table. Random rows are drawn
// uniformly from 1..RANDOM_ROW_MAX, so two draws repeat with a chance of
// about 1 in 39,000. Nothing is stored to avoid repeats.
export const RANDOM_ROW_MAX = 39000;

// A uniformly random row number in 1..RANDOM_ROW_MAX.
export function randomRow(): number {
  return Math.floor(Math.random() * RANDOM_ROW_MAX) + 1;
}

@Component({
  selector: 'app-quotes',
  imports: [QuoteDetailComponent],
  templateUrl: './quotes.component.html',
  styleUrl: './quotes.component.css',
})
export class QuotesComponent {
  private readonly quoteService = inject(QuoteService);

  // viewChild() is a signal that holds the element marked #listTop in the
  // template (undefined until Angular has rendered it). We only use it to
  // scroll; it plays no part in loading data.
  private readonly listTop = viewChild<ElementRef<HTMLElement>>('listTop');
  readonly pageSize = 10;

  // List state.
  readonly quotes = signal<Quote[]>([]);
  readonly listLoading = signal(false);
  readonly listError = signal<string | null>(null);
  readonly offset = signal(0); // 0-based row offset of the first quote shown
  readonly isLastRange = signal(false);

  // Search over the loaded quotes.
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

  readonly hasNextPage = computed(() => !this.isLastRange() && this.quotes().length > 0);

  // Show the details panel once anything was selected or shuffled.
  readonly hasDetail = computed(
    () =>
      this.selectedId() !== null ||
      this.detailLoading() ||
      this.detailError() !== null ||
      this.selectedQuote() !== null,
  );

  private readonly offset$ = new Subject<number>();
  private readonly detail$ = new Subject<DetailRequest>();

  constructor() {
    // switchMap cancels the in-flight request when the offset changes again,
    // so only the latest range can update the list signals.
    this.offset$
      .pipe(
        tap(() => {
          this.listLoading.set(true);
          this.listError.set(null);
        }),
        switchMap((offset) =>
          this.loadRange(offset).pipe(
            map((data): Result<Range> => ({ data, error: null })),
            catchError((err: HttpErrorResponse) =>
              of<Result<Range>>({ data: null, error: describeHttpError(err) }),
            ),
          ),
        ),
        takeUntilDestroyed(),
      )
      .subscribe((result) => {
        if (result.data) {
          this.quotes.set(result.data.quotes);
          this.offset.set(result.data.offset);
          this.isLastRange.set(result.data.isLast);
        } else {
          this.quotes.set([]);
        }
        this.listError.set(result.error);
        this.listLoading.set(false);
      });

    // Selecting or shuffling quickly: switchMap unsubscribes from (and
    // HttpClient aborts) the previous details request, so an older, slower
    // response can never overwrite the latest one.
    this.detail$
      .pipe(
        tap(() => {
          this.detailLoading.set(true);
          this.detailError.set(null);
          this.selectedQuote.set(null);
        }),
        switchMap((request) =>
          this.loadDetail(request).pipe(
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
        if (result.data) {
          this.selectedId.set(result.data.id); // highlights it if it is in the list
        }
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

    // Landing: start at a random row instead of the first one.
    this.loadAt(randomRow() - 1);
  }

  // Load 10 quotes starting at a 0-based row offset.
  loadAt(offset: number): void {
    if (!Number.isInteger(offset) || offset < 0) { // Ignore invalid offsets.
      return;
    }
    this.offset$.next(offset);
  }

  // Next / Previous are at the bottom of the list. Without scrolling, the
  // user would be left looking at the pager while new quotes load above.
  // The browser has no full page reload here: only the list data changes.
  previous(): void {
    this.loadAt(Math.max(0, this.offset() - this.pageSize));
    this.scrollToListTop();
  }

  next(): void {
    this.loadAt(this.offset() + this.pageSize);
    this.scrollToListTop();
  }

  // Smoothly scroll the start of the list into view, but only if it is above
  // the screen. Users who ask their OS for less motion get an instant jump.
  private scrollToListTop(): void {
    const element = this.listTop()?.nativeElement;
    if (!element || element.getBoundingClientRect().top >= 0) {
      return;
    }
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    // ?. because test environments (jsdom) do not implement scrolling.
    element.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  select(id: number): void {
    this.selectedId.set(id);
    this.detail$.next({ kind: 'id', id });
  }

  // Show a random quote from the whole table in the details panel.
  shuffle(): void {
    this.detail$.next({ kind: 'random' });
  }

  private loadDetail(request: DetailRequest): Observable<Quote | null> {
    if (request.kind === 'id') {
      return this.quoteService.getQuote(request.id);
    }
    // page=n&size=1 returns exactly row n, so gaps in ids never matter.
    return this.quoteService.getQuotes(randomRow(), 1).pipe(map((quotes) => quotes[0] ?? null));
  }

  // 10 quotes from `offset`. If the table ends before 10 rows, the end is now
  // known (offset + rows found), so load the last 10 rows instead.
  private loadRange(offset: number): Observable<Range> {
    return this.fetchRows(offset).pipe(
      switchMap((quotes) => {
        if (quotes.length === this.pageSize || offset === 0) {
          return of({ quotes, offset, isLast: quotes.length < this.pageSize });
        }
        const lastOffset = Math.max(0, offset + quotes.length - this.pageSize);
        return this.fetchRows(lastOffset).pipe(
          map((last) => ({ quotes: last, offset: lastOffset, isLast: true })),
        );
      }),
    );
  }

  // The API pages in fixed blocks (offset = (page - 1) * size), so a range
  // that starts mid-block is read from the one or two size-10 pages that
  // cover it.
  private fetchRows(offset: number): Observable<Quote[]> {
    const firstPage = Math.floor(offset / this.pageSize) + 1;
    const skip = offset % this.pageSize;
    const pages = skip === 0 ? [firstPage] : [firstPage, firstPage + 1];
    return forkJoin(pages.map((page) => this.quoteService.getQuotes(page, this.pageSize))).pipe(
      map((results) => results.flat().slice(skip, skip + this.pageSize)),
    );
  }
}
