import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { EMAIL_MAX_LENGTH } from '../auth/auth.model';
import { AuthService, describeLoginError } from '../auth/auth.service';
import { safeReturnUrl } from '../auth/return-url';
import { toAppError } from '../core/http/app-error';

// Sign-in page. Styled with the shared design system only (no component CSS).
@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.component.html',
})
export class LoginComponent {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  // Set by the register page when the account was created but signing in
  // right after it failed. Read while the navigation here is running.
  protected readonly registeredEmail: string | null =
    this.router.currentNavigation()?.extras.state?.['registeredEmail'] ?? null;

  // NonNullableFormBuilder: reset() goes back to '' (not null), so the
  // value is typed as { email: string; password: string }.
  protected readonly form = inject(NonNullableFormBuilder).group({
    email: [
      this.registeredEmail ?? '',
      [Validators.required, Validators.email, Validators.maxLength(EMAIL_MAX_LENGTH)],
    ],
    // Only "required" on sign-in. Password rules belong on registration;
    // checking them here could lock out an existing account.
    password: ['', Validators.required],
  });

  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);

  // Show a field's error only after the user has left it or pressed Sign in.
  protected showErrors(name: 'email' | 'password'): boolean {
    const control = this.form.controls[name];
    return control.invalid && control.touched;
  }

  protected submit(): void {
    if (this.loading()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    this.loading.set(true);
    this.error.set(null);

    this.auth
      .login(this.form.getRawValue())
      .pipe(
        finalize(() => this.loading.set(false)),
        // Cancel the request if the user leaves the page mid-sign-in.
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe({
        next: () => this.router.navigateByUrl(safeReturnUrl(this.route)),
        error: (err: unknown) => {
          this.error.set(describeLoginError(err));
          if (toAppError(err).kind === 'unauthorized') {
            this.form.controls.password.reset();
          }
        },
      });
  }

  protected logout(): void {
    this.auth.logout();
    this.form.reset();
  }
}
