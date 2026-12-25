import { HttpInterceptorFn } from '@angular/common/http';
import { authInterceptor } from '../../auth/auth.interceptor';
import { baseUrlInterceptor } from './base-url.interceptor';
import { errorInterceptor } from './error.interceptor';
import { retryInterceptor } from './retry.interceptor';

export * from './app-error';
export { MAX_RETRIES, RETRY_POLICY, retryDelayMs } from './retry.interceptor';

// Order matters. A request passes through these top to bottom; its
// response (or error) comes back bottom to top:
//
//   errorInterceptor   last to see an error: maps it to AppError once
//     retryInterceptor  retries transient GET failures with backoff
//       authInterceptor  adds the Bearer token; ends the session on 401
//         baseUrlInterceptor  points /api at the gateway in production
//           -> gateway -> QuotesAPI
//
// - error outermost: retry and auth must see the raw HttpErrorResponse
//   (status, Retry-After), and the app must see exactly one AppError after
//   the last attempt, not one per attempt.
// - retry outside auth: each attempt runs authInterceptor again, so it sends
//   the token that is valid at that moment (or none, if the session ended
//   during the backoff) instead of reusing the first attempt's header.
// - auth inside retry: it sees every attempt's 401 directly.
// - base URL innermost: everything above only sees /api/... URLs.
export const apiInterceptors: HttpInterceptorFn[] = [
  errorInterceptor,
  retryInterceptor,
  authInterceptor,
  baseUrlInterceptor,
];
