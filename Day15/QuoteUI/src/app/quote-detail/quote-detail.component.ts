import { Component, computed, input } from '@angular/core';
import { Quote } from '../quotes/quote.model';

// Text size steps for the featured quote, by character count. Short quotes
// get large type to fill the card; long ones step down to a reading size,
// and past that the card grows instead of shrinking the text further.
const SIZE_STEPS: ReadonlyArray<[maxLength: number, size: string]> = [
  [60, 'xl'],
  [140, 'lg'],
  [260, 'md'],
];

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

  readonly textSize = computed(() => {
    const length = this.quote()?.text.length ?? 0;
    return SIZE_STEPS.find(([max]) => length <= max)?.[1] ?? 'sm';
  });
}
