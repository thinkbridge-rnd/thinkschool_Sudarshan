import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';

// QuotesAPI is reached through the relative /api prefix (baseUrlInterceptor
// adds the host). The token is only sent there, never to other hosts.
const QUOTES_API_PREFIX = '/api/';
// Auth endpoints never need the access token (login, refresh, register).
const AUTH_ENDPOINTS_PREFIX = '/api/auth/';

function needsToken(url: string): boolean {
  return url.startsWith(QUOTES_API_PREFIX) && !url.startsWith(AUTH_ENDPOINTS_PREFIX);
}

// A functional interceptor runs for every HttpClient request. It adds
// "Authorization: Bearer <token>" when a user is signed in. If the API
// rejects that token with 401 (expired or invalid), the session ends so the
// UI shows the user as signed out.
//
// Public endpoints such as GET /api/quotes ignore the header, so sending it
// there is harmless.
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!needsToken(req.url)) {
    return next(req);
  }

  const auth = inject(AuthService);
  const token = auth.accessToken();
  if (!token) {
    return next(req);
  }

  // Requests are immutable: clone() returns a copy with the extra header.
  const authorized = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });

  return next(authorized).pipe(
    catchError((err: unknown) => {
      if (err instanceof HttpErrorResponse && err.status === 401) {
        auth.expireSession(token);
      }
      // Re-throw so the component that made the call still sees the error.
      return throwError(() => err);
    }),
  );
};
