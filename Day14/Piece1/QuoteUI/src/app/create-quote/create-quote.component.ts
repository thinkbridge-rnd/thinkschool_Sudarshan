import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { AUTHOR_MAX_LENGTH, Quote } from '../quotes/quote.model';
import { QuoteService } from '../quotes/quote.service';

type Field = 'author' | 'text';
// DOM order, used to focus the first invalid field.
const FIELDS: Field[] = ['author', 'text'];

// Same rules as the backend's QuoteValidator: the value must not be empty or
// whitespace only. The backend trims before saving, so the UI checks the
// trimmed value too.
function notBlank(control: AbstractControl<string>): ValidationErrors | null {
  return control.value.trim() ? null : { required: true };
}

function maxTrimmedLength(max: number) {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    const length = control.value.trim().length;
    return length > max ? { maxlength: { requiredLength: max, actualLength: length } } : null;
  };
}

// Page for POST /api/quotes. The route's authGuard only opens it with a
// token in memory; authInterceptor adds the Bearer header to the request.
@Component({
  selector: 'app-create-quote',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './create-quote.component.html',
})
export class CreateQuoteComponent {
  protected readonly auth = inject(AuthService);
  private readonly quotes = inject(QuoteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly authorMaxLength = AUTHOR_MAX_LENGTH;

  protected readonly form = inject(NonNullableFormBuilder).group({
    author: ['', [notBlank, maxTrimmedLength(AUTHOR_MAX_LENGTH)]],
    text: ['', notBlank],
  });

  protected readonly submitting = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly created = signal<Quote | null>(null);

  // The inputs, so the first invalid one can be focused. viewChild() must
  // be a class field of its own (the compiler does not allow it in an object).
  private readonly authorInput = viewChild<ElementRef<HTMLInputElement>>('authorInput');
  private readonly textInput = viewChild<ElementRef<HTMLTextAreaElement>>('textInput');
  private readonly inputs = { author: this.authorInput, text: this.textInput };

  protected showErrors(name: Field): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected submit(): void {
    if (this.submitting()) return;
    this.created.set(null);
    this.error.set(null);

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusFirstInvalid();
      return;
    }

    this.submitting.set(true);
    const { author, text } = this.form.getRawValue();

    this.quotes
      .createQuote({ author: author.trim(), text: text.trim() })
      .pipe(
        finalize(() => this.submitting.set(false)),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: (quote) => {
          this.created.set(quote);
          this.form.reset();
          this.inputs.author()?.nativeElement.focus();
        },
        error: (err: HttpErrorResponse) => this.handleError(err),
      });
  }

  private handleError(err: HttpErrorResponse): void {
    switch (err.status) {
      case 400: {
        // ValidationProblem: { errors: { author: ["..."], text: ["..."] } }.
        // Show each message under its field. Editing the field clears it,
        // because setValue re-runs the validators.
        const errors = (err.error?.errors ?? {}) as Partial<Record<Field, string[]>>;
        for (const name of FIELDS) {
          const message = errors[name]?.[0];
          if (message) {
            const control = this.form.controls[name];
            control.setErrors({ server: message });
            control.markAsTouched(); // showErrors() only shows touched fields.
          }
        }
        this.error.set('Please fix the highlighted fields.');
        this.focusFirstInvalid();
        return;
      }
      case 401:
        // The token was rejected (expired or invalid). authInterceptor has
        // already ended the session; sign in again and come back here.
        this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return;
      case 403:
        this.error.set('Your account is not allowed to add quotes.');
        return;
      case 0:
        this.error.set('Cannot reach the Quotes API. Is it running on localhost:5000?');
        return;
      default:
        this.error.set(
          err.status >= 500
            ? 'The server could not save your quote. Please try again in a moment.'
            : `Saving failed (HTTP ${err.status}).`,
        );
    }
  }

  private focusFirstInvalid(): void {
    const first = FIELDS.find((name) => this.form.controls[name].invalid);
    if (first) this.inputs[first]()?.nativeElement.focus();
  }
}
