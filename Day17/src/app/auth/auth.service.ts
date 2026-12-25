import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, map } from 'rxjs';
import { toAppError } from '../core/http/app-error';
import {
  AuthSession,
  LoginRequest,
  LoginResponse,
  RegisterRequest,
  RegisterResponse,
} from './auth.model';

// Holds the signed-in user's access token in memory only.
//
// Why memory and not localStorage/sessionStorage? Any script on the page
// (an XSS bug, a bad dependency) can read web storage and steal the token.
// A value inside this service is much harder to reach. The trade-off: a page
// reload signs the user out. Refresh tokens will fix that in a later step.
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly loginUrl = '/api/auth/login';
  private readonly registerUrl = '/api/auth/register';

  // The one writable signal. Everything else is derived from it, so the
  // header, the login page and the interceptor can never disagree.
  private readonly session = signal<AuthSession | null>(null);
  private readonly expired = signal(false);
  private expiryTimer: ReturnType<typeof setTimeout> | undefined;

  // Read-only views for components (they cannot call .set() on these).
  readonly isAuthenticated = computed(() => this.session() !== null);
  readonly userEmail = computed(() => this.session()?.email ?? null);
  // True after a session ended because the token expired (not on logout).
  readonly sessionExpired = this.expired.asReadonly();

  // POST /api/auth/login. On 200 the session starts; errors are passed on
  // to the caller (see describeLoginError for the messages).
  login(credentials: LoginRequest): Observable<void> {
    return this.http
      .post<LoginResponse>(this.loginUrl, credentials)
      .pipe(map((response) => this.startSession(credentials.email, response)));
  }

  // POST /api/auth/register. Creates the account only; call login() after it
  // to start a session.
  register(credentials: RegisterRequest): Observable<RegisterResponse> {
    return this.http.post<RegisterResponse>(this.registerUrl, credentials);
  }

  // The token to send, or null. A token past its expiry ends the session
  // here too: a timer can fire late when the tab sleeps, so the clock is
  // checked again on every request.
  accessToken(): string | null {
    const current = this.session();
    if (!current) return null;
    if (Date.now() >= current.expiresAt) {
      this.expireSession();
      return null;
    }
    return current.accessToken;
  }

  // Signing out clears the client state only. The backend's
  // POST /api/auth/logout revokes a refresh token, and this UI does not keep
  // refresh tokens yet (out of scope), so there is nothing to send it.
  logout(): void {
    this.endSession(false);
  }

  // Ends the session because the token is no longer valid. Pass the token
  // that was rejected so a late 401 cannot end a newer session.
  expireSession(rejectedToken?: string): void {
    const current = this.session();
    if (!current) return;
    if (rejectedToken && rejectedToken !== current.accessToken) return;
    this.endSession(true);
  }

  private startSession(email: string, response: LoginResponse): void {
    const lifetimeMs = response.expires_in * 1000;
    this.session.set({
      email,
      accessToken: response.access_token,
      expiresAt: Date.now() + lifetimeMs,
    });
    this.expired.set(false);

    // Sign out on time even when no request is made. With zoneless change
    // detection the signal update alone refreshes the header.
    clearTimeout(this.expiryTimer);
    this.expiryTimer = setTimeout(() => this.expireSession(), lifetimeMs);
  }

  private endSession(expired: boolean): void {
    clearTimeout(this.expiryTimer);
    this.expiryTimer = undefined;
    this.session.set(null);
    this.expired.set(expired);
  }
}

// A readable message for a failed POST /api/auth/login. Only the cases
// where sign-in needs different wording; the rest use AppError's message.
export function describeLoginError(err: unknown): string {
  const error = toAppError(err);
  switch (error.kind) {
    // 401 has no body. It means an unknown email or a wrong password; the
    // message does not say which, so it cannot be used to find accounts.
    case 'unauthorized':
      return 'Incorrect email or password.';
    case 'server':
      return 'The server could not sign you in right now. Please try again in a moment.';
    default:
      // network; 400 with a JSON-string body such as "Email and password
      // are required." (AppError uses that string as its message).
      return error.message;
  }
}

// A readable message for a failed POST /api/auth/register.
export function describeRegisterError(err: unknown): string {
  const error = toAppError(err);
  switch (error.kind) {
    case 'conflict':
      return 'An account with this email already exists. Sign in instead, or use another email.';
    case 'server':
      return 'The server could not create your account right now. Please try again in a moment.';
    default:
      // network; 400 with a JSON-string body such as "Invalid email format."
      return error.message;
  }
}
