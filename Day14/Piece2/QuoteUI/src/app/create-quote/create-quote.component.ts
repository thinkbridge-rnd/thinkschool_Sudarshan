import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormField,
  FormRoot,
  TreeValidationResult,
  form,
  maxLengthError,
  requiredError,
  submit,
  validate,
} from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../auth/auth.service';
import { AUTHOR_MAX_LENGTH, CreateQuoteRequest, Quote } from '../quotes/quote.model';
import { QuoteService } from '../quotes/quote.service';

type Field = keyof CreateQuoteRequest;
// DOM order, used to focus the first invalid field.
const FIELDS: readonly Field[] = ['author', 'text'];
const EMPTY_DRAFT: CreateQuoteRequest = { author: '', text: '' };

// Page for POST /api/quotes, built with Signal Forms (@angular/forms/signals,
// experimental in Angular 21). The route's authGuard only opens it with a
// token in memory; authInterceptor adds the Bearer header to the request.
@Component({
  selector: 'app-create-quote',
  imports: [FormRoot, FormField, RouterLink],
  templateUrl: './create-quote.component.html',
})
export class CreateQuoteComponent {
  protected readonly auth = inject(AuthService);
  private readonly quotes = inject(QuoteService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly authorMaxLength = AUTHOR_MAX_LENGTH;

  // The model is a plain signal. The form does not copy it: typing in an
  // input writes straight into draft(), and draft.set() updates the inputs.
  private readonly draft = signal<CreateQuoteRequest>({ ...EMPTY_DRAFT });

  // form() turns the model into a tree of fields: quoteForm.author() is the
  // author field's state (value, errors, touched, dirty, ...), all signals.
  // The schema function declares the rules once; they re-run on every change.
  // Public so tests can read field state.
  readonly quoteForm = form(
    this.draft,
    (quote) => {
      // Same rules as the backend's QuoteValidator: not empty or whitespace.
      // The built-in required() accepts "   ", so these check the trimmed
      // value, which is what the backend saves.
      validate(quote.author, ({ value }) =>
        value().trim() ? undefined : requiredError({ message: "Enter the author's name." }),
      );
      validate(quote.author, ({ value }) =>
        value().trim().length > AUTHOR_MAX_LENGTH
          ? maxLengthError(AUTHOR_MAX_LENGTH, {
              message: `Author must be at most ${AUTHOR_MAX_LENGTH} characters.`,
            })
          : undefined,
      );
      validate(quote.text, ({ value }) =>
        value().trim() ? undefined : requiredError({ message: 'Enter the quote text.' }),
      );
    },
    {
      // [formRoot] on the <form> calls submit(): it marks every field as
      // touched, then runs action when the form is valid, otherwise onInvalid.
      submission: {
        action: () => this.save(),
        onInvalid: () => {
          this.clearMessages();
          this.focusFirstInvalid();
        },
      },
    },
  );

  // Form-level messages. 400 field errors live on the fields instead.
  protected readonly error = signal<string | null>(null);
  protected readonly created = signal<Quote | null>(null);

  // Errors show once the user has left the field or pressed Add quote.
  protected showErrors(name: Field): boolean {
    const field = this.quoteForm[name]();
    return field.invalid() && field.touched();
  }

  // Ctrl+Enter in the quote box: same path as the submit button.
  protected submitFromKeyboard(): void {
    void submit(this.quoteForm);
  }

  // Returns errors for submit() to attach to fields, or undefined.
  private async save(): Promise<TreeValidationResult> {
    this.clearMessages();
    const { author, text } = this.draft();

    try {
      // HttpClient returns an Observable; submit() wants a Promise.
      // takeUntilDestroyed cancels the request if the user leaves the page,
      // and defaultValue (null) is then returned instead of an error.
      const quote = await firstValueFrom(
        this.quotes
          .createQuote({ author: author.trim(), text: text.trim() })
          .pipe(takeUntilDestroyed(this.destroyRef)),
        { defaultValue: null },
      );
      if (!quote) return undefined;

      this.created.set(quote);
      // reset(value) sets the model and makes every field pristine and
      // untouched again, so no "required" errors flash after success.
      this.quoteForm().reset({ ...EMPTY_DRAFT });
      this.quoteForm.author().focusBoundControl();
      return undefined;
    } catch (err) {
      return this.handleError(err as HttpErrorResponse);
    }
  }

  private handleError(err: HttpErrorResponse): TreeValidationResult {
    switch (err.status) {
      case 400: {
        // ValidationProblem: { errors: { author: ["..."], text: ["..."] } }.
        // Returned errors are attached to their fields by submit() and are
        // cleared automatically when that field's value changes.
        const serverErrors = (err.error?.errors ?? {}) as Partial<Record<Field, string[]>>;
      
        const fieldErrors = FIELDS.filter((name) => serverErrors[name]?.[0]).map((name) => ({
          fieldTree: this.quoteForm[name],
          kind: 'server',
          message: serverErrors[name]![0],
        })) ;
        
        // If there are no field-specific errors, show a general error message.
        if (fieldErrors.length === 0) {
          this.error.set('Unable to save the quote. Please check your input.');
          return undefined;
        }
        
        this.error.set('Please fix the highlighted fields.');
        fieldErrors[0]?.fieldTree().focusBoundControl();
        return fieldErrors;
      }
      case 401:
        // The token was rejected (expired or invalid). authInterceptor has
        // already ended the session; sign in again and come back here.
        this.router.navigate(['/login'], { queryParams: { returnUrl: this.router.url } });
        return undefined;
      case 403:
        this.error.set('Your account is not allowed to add quotes.');
        return undefined;
      case 0:
        this.error.set('Cannot reach the Quotes API. Is it running on localhost:5000?');
        return undefined;
      default:
        // Kept out of the field tree on purpose: a form-level submission
        // error would make the form invalid and block "try again".
        this.error.set(
          err.status >= 500
            ? 'The server could not save your quote. Please try again in a moment.'
            : `Saving failed (HTTP ${err.status}).`,
        );
        return undefined;
    }
  }

  private clearMessages(): void {
    this.error.set(null);
    this.created.set(null);
  }

  private focusFirstInvalid(): void {
    const first = FIELDS.find((name) => this.quoteForm[name]().invalid());
    if (first) this.quoteForm[first]().focusBoundControl();
  }
}
