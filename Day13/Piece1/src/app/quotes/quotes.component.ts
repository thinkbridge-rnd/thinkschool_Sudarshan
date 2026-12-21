import { Component, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Quote } from './quote.model';
import { QuoteService } from './quote.service';

@Component({
  selector: 'app-quotes',
  templateUrl: './quotes.component.html',
  styleUrl: './quotes.component.css',
})
export class QuotesComponent {
  private readonly quoteService = inject(QuoteService);
  readonly error = signal<string | null>(null);

  // API data; null until the first response arrives.
  readonly quotes = signal<Quote[] | null>(null);
  // What the user typed in the search box.
  readonly searchTerm = signal('');

  // Derived from both signals: quotes whose author or text contains the term.
  readonly filteredQuotes = computed(() => {
    const quotes = this.quotes() ?? [];
    const term = this.searchTerm().trim().toLowerCase();
    if (!term) {
      return quotes;
    }
    return quotes.filter(
      (q) => q.author.toLowerCase().includes(term) || q.text.toLowerCase().includes(term),
    );
  });

  constructor() {
    this.quoteService
      .getQuotes(1, 10)
      .pipe(takeUntilDestroyed())
      .subscribe({
      next: (quotes) => {
        this.quotes.set(quotes);
        this.error.set(null);
      },
      error: (err) => {
        console.error('Failed to load quotes', err);
        this.error.set('Unable to load quotes.');
      },
    });

    // Logging only: never writes to a signal.
    effect(() => {
      const term = this.searchTerm();
      if (term) {
        console.log(`Search "${term}": ${this.filteredQuotes().length} match(es)`);
      }
    });
  }
}
