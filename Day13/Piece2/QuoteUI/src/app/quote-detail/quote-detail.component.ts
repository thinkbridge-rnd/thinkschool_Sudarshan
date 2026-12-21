import { Component, input } from '@angular/core';
import { Quote } from '../quotes/quote.model';

// Presentational: shows the state of the details request that the list owns.
@Component({
  selector: 'app-quote-detail',
  templateUrl: './quote-detail.component.html',
  styleUrl: './quote-detail.component.css',
})
export class QuoteDetailComponent {
  readonly quote = input<Quote | null>(null);
  readonly loading = input(false);
  readonly error = input<string | null>(null);
}
