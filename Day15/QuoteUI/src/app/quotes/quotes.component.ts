import { Component, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  Observable,
  Subject,
  catchError,
  debounceTime,
  forkJoin,
  map,
  of,
  switchMap,
  tap,
} from 'rxjs';
import { QuoteDetailComponent } from '../quote-detail/quote-detail.component';
import { Quote } from './quote.model';
import { toAppError } from '../core/http/app-error';
import { QuoteService } from './quote.service';

// Outcome of one request, so stale requests never touch the signals.
type Result<T> = { data: T; error: null } | { data: null; error: string };

// One loaded slice of the table: its quotes, the 0-based row offset of the
// first one, and whether it ends at the last row.
interface Range {
  quotes: Quote[];
  offset: number;
  isLast: boolean;
}
  
// What the list should load: 10 rows from `offset` of the whole table, or
// of the quotes matching `search` ('' = no search).
interface ListQuery {
  offset: number;
  search: string;
}

// Wait this long after the last keystroke before searching, so typing
// "wisdom" sends one request instead of six. Enter searches at once.
export const SEARCH_DEBOUNCE_MS = 300;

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

  // Search. searchTerm is what is typed in the box; activeSearch is the
  // trimmed term the list was last asked for (the API filters all quotes,
  // not just this page). They differ for a moment while the user types.
  readonly searchTerm = signal('');
  readonly activeSearch = signal('');
  // Where the user was browsing before searching; clearing returns there.
  private browseOffset = 0;
  private lastQuery: ListQuery = { offset: 0, search: '' };

  // Details state.
  readonly selectedId = signal<number | null>(null);
  readonly selectedQuote = signal<Quote | null>(null);
  readonly detailLoading = signal(false);
  readonly detailError = signal<string | null>(null);

  // Derived from both search signals: true while the box holds a term the
  // list has not been loaded for yet (debounce pending).
  readonly searchPending = computed(() => this.searchTerm().trim() !== this.activeSearch());
  readonly isSearching = computed(() => this.activeSearch() !== '');

  readonly hasNextPage = computed(() => !this.isLastRange() && this.quotes().length > 0);

  // Show the details panel once anything was selected or shuffled.
  readonly hasDetail = computed(
    () =>
      this.selectedId() !== null ||
      this.detailLoading() ||
      this.detailError() !== null ||
      this.selectedQuote() !== null,
  );

  private readonly query$ = new Subject<ListQuery>();
  private readonly searchInput$ = new Subject<string>();
  private readonly detail$ = new Subject<DetailRequest>();

  constructor() {
    // switchMap cancels the in-flight request when a new query arrives (new
    // page or new search term), so only the latest one can update the list.
    this.query$
      .pipe(
        tap((query) => {
          this.lastQuery = query;
          this.listLoading.set(true);
          this.listError.set(null);
        }),
        switchMap((query) =>
          this.loadRange(query).pipe(
            map((data): Result<Range> => ({ data, error: null })),
            catchError((err: unknown) =>
              of<Result<Range>>({ data: null, error: toAppError(err).message }),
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

    // Typing: search once the user pauses. applySearch ignores a term that
    // is already active, so "ada" -> "ada " sends nothing new.
    this.searchInput$
      .pipe(debounceTime(SEARCH_DEBOUNCE_MS), takeUntilDestroyed())
      .subscribe((term) => this.applySearch(term));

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
            catchError((err: unknown) => {
              // 404 is the empty case (no such quote), not a failure.
              // toAppError is a no-op for errors already mapped by
              // errorInterceptor, and also covers non-HTTP errors.
              const error = toAppError(err);
              return of<Result<Quote | null>>(
                error.kind === 'not-found'
                  ? { data: null, error: null }
                  : { data: null, error: error.message },
              );
            }),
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
      const term = this.activeSearch();
      if (term && !this.listLoading()) {
        console.log(`Search "${term}": ${this.quotes().length} result(s) on this page`);
      }
    });

    // Landing: start at a random row instead of the first one.
    this.loadAt(randomRow() - 1);
  }

  // Load 10 quotes starting at a 0-based offset, within the active search.
  loadAt(offset: number): void {
    if (!Number.isInteger(offset) || offset < 0) { // Ignore invalid offsets.
      return;
    }
    this.query$.next({ offset, search: this.activeSearch() });
  }

  // "Try again" repeats exactly the request that failed.
  retry(): void {
    this.query$.next(this.lastQuery);
  }

  // Every keystroke in the search box.
  onSearchInput(value: string): void {
    this.searchTerm.set(value);
    this.searchInput$.next(value);
  }

  // Run a search now (Enter, or after the debounce). A new term starts at
  // its first result; clearing the box goes back to where browsing was.
  applySearch(value: string): void {
    const term = value.trim();
    if (term === this.activeSearch()) {
      return;
    }
    if (!this.activeSearch()) {
      this.browseOffset = this.offset();
    }
    this.activeSearch.set(term);
    this.loadAt(term ? 0 : this.browseOffset);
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

  // 10 quotes from `offset`. Browsing: if the table ends before 10 rows, the
  // end is now known (offset + rows found), so load the last 10 rows
  // instead. Searching: a short page is simply the last page of results.
  // Each search request scans the table, so it is not repeated just to fill
  // the page; only an empty page after a full one (results were an exact
  // multiple of 10) steps back to the previous page.
  private loadRange({ offset, search }: ListQuery): Observable<Range> {
    return this.fetchRows(offset, search).pipe(
      switchMap((quotes) => {
        const isLast = quotes.length < this.pageSize;
        if (!isLast || offset === 0 || (search && quotes.length > 0)) {
          return of({ quotes, offset, isLast });
        }
        const lastOffset = search
          ? offset - this.pageSize
          : Math.max(0, offset + quotes.length - this.pageSize);
        return this.fetchRows(lastOffset, search).pipe(
          map((last) => ({ quotes: last, offset: lastOffset, isLast: true })),
        );
      }),
    );
  }

  // The API pages in fixed blocks (offset = (page - 1) * size), so a range
  // that starts mid-block is read from the one or two size-10 pages that
  // cover it. Searches always start at 0 and move by 10: one request.
  private fetchRows(offset: number, search: string): Observable<Quote[]> {
    const firstPage = Math.floor(offset / this.pageSize) + 1;
    const skip = offset % this.pageSize;
    const pages = skip === 0 ? [firstPage] : [firstPage, firstPage + 1];
    return forkJoin(
      pages.map((page) => this.quoteService.getQuotes(page, this.pageSize, search)),
    ).pipe(map((results) => results.flat().slice(skip, skip + this.pageSize)));
  }
}
