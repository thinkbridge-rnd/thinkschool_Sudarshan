import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  FormField,
  FormRoot,
  TreeValidationResult,
  email,
  form,
  maxLengthError,
  minLengthError,
  patternError,
  requiredError,
  validate,
} from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, map, of, switchMap } from 'rxjs';
import {
  EMAIL_MAX_LENGTH,
  PASSWORD_MAX_BYTES,
  PASSWORD_MIN_LENGTH,
  RegisterRequest,
} from '../auth/auth.model';
import { AuthService, describeRegisterError } from '../auth/auth.service';
import { safeReturnUrl } from '../auth/return-url';
import { AppError, toAppError } from '../core/http/app-error';

// confirmPassword only guards against typos; it is never sent to the API.
interface RegisterDraft extends RegisterRequest {
  confirmPassword: string;
}

type Field = keyof RegisterDraft;
// DOM order, used to focus the first invalid field.
const FIELDS: readonly Field[] = ['email', 'password', 'confirmPassword'];

// The API's own rule: there must be a dot in the domain.
const API_EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const INVALID_EMAIL = 'Enter a valid email address, like name@example.com.';

// Page for POST /api/auth/register, built with Signal Forms like the
// create-quote page. The API returns no tokens, so a successful registration
// is followed by a normal sign-in with the same credentials.
@Component({
  selector: 'app-register',
  imports: [FormRoot, FormField, RouterLink],
  templateUrl: './register.component.html',
})
export class RegisterComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly passwordMinLength = PASSWORD_MIN_LENGTH;

  private readonly draft = signal<RegisterDraft>({ email: '', password: '', confirmPassword: '' });

  // Public so tests can read field state.
  readonly registerForm = form(
    this.draft,
    (user) => {
      validate(user.email, ({ value }) =>
        value() ? undefined : requiredError({ message: 'Enter your email address.' }),
      );
      validate(user.email, ({ value }) =>
        value().length > EMAIL_MAX_LENGTH
          ? maxLengthError(EMAIL_MAX_LENGTH, {
              message: `Email must be at most ${EMAIL_MAX_LENGTH} characters.`,
            })
          : undefined,
      );
      validate(user.email, ({ value }) =>
        value() && !API_EMAIL_PATTERN.test(value())
          ? patternError(API_EMAIL_PATTERN, { message: INVALID_EMAIL })
          : undefined,
      );
      // Angular's stricter check, which the sign-in form also applies.
      // Without it, an address could register but then fail to sign in.
      email(user.email, { message: INVALID_EMAIL });

      validate(user.password, ({ value }) => {
        const password = value();
        // The API also rejects a password made only of spaces.
        if (!password.trim()) return requiredError({ message: 'Enter a password.' });
        if (password.length < PASSWORD_MIN_LENGTH) {
          return minLengthError(PASSWORD_MIN_LENGTH, {
            message: `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`,
          });
        }
        // Bytes, not characters: "é" takes 2 bytes and most emoji take 4.
        if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) {
          return maxLengthError(PASSWORD_MAX_BYTES, {
            message: 'Password is too long. Please use a shorter one.',
          });
        }
        return undefined;
      });

      // valueOf() reads the other field, so this re-runs when either changes.
      validate(user.confirmPassword, ({ value, valueOf }) => {
        if (!value()) return requiredError({ message: 'Enter the password again.' });
        return value() === valueOf(user.password)
          ? undefined
          : { kind: 'passwordMismatch', message: 'Passwords do not match.' };
      });
    },
    {
      submission: {
        action: () => this.register(),
        onInvalid: () => {
          this.error.set(null);
          this.focusFirstInvalid();
        },
      },
    },
  );

  // Form-level message. "Email already registered" lives on the field.
  protected readonly error = signal<string | null>(null);

  // Errors show once the user has left the field or pressed Create account.
  protected showErrors(name: Field): boolean {
    const field = this.registerForm[name]();
    return field.invalid() && field.touched();
  }

  // Returns errors for submit() to attach to fields, or undefined.
  private async register(): Promise<TreeValidationResult> {
    this.error.set(null);
    const { email, password } = this.draft();
    const credentials: RegisterRequest = { email, password };

    try {
      const outcome = await firstValueFrom(
        this.auth.register(credentials).pipe(
          switchMap(() =>
            this.auth.login(credentials).pipe(
              map(() => 'signed-in' as const),
              // The account exists now, so a failed sign-in must not look
              // like a failed registration: trying again would give 409.
              catchError(() => of('created' as const)),
            ),
          ),
          takeUntilDestroyed(this.destroyRef),
        ),
        // The user left the page: do nothing.
        { defaultValue: null },
      );

      if (outcome === 'signed-in') {
        await this.router.navigateByUrl(safeReturnUrl(this.route));
      } else if (outcome === 'created') {
        // Navigation state, not the URL, so the email stays out of links.
        await this.router.navigate(['/login'], {
          queryParamsHandling: 'preserve',
          state: { registeredEmail: email },
        });
      }
      return undefined;
    } catch (err) {
      return this.handleError(toAppError(err));
    }
  }

  private handleError(error: AppError): TreeValidationResult {
    const message = describeRegisterError(error);
    if (error.kind === 'conflict') {
      // Attached to the field by submit(); cleared when the email changes.
      this.registerForm.email().focusBoundControl();
      return { fieldTree: this.registerForm.email, kind: 'server', message };
    }
    this.error.set(message);
    return undefined;
  }

  private focusFirstInvalid(): void {
    const first = FIELDS.find((name) => this.registerForm[name]().invalid());
    if (first) this.registerForm[first]().focusBoundControl();
  }
}
