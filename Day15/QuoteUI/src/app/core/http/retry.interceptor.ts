import {
  HttpContextToken,
  HttpErrorResponse,
  HttpInterceptorFn,
  HttpRequest,
} from '@angular/common/http';
import { defer, retry, throwError, timer } from 'rxjs';

// Retry policy for transient failures.
//
// - Only GET/HEAD. They are safe to repeat; POST /api/quotes is not (a
//   retry after a lost response could save the quote twice).
// - At most 2 retries (3 attempts), so a real outage is reported in about
//   1.5 s instead of leaving the user waiting.
// - Exponential backoff with "equal jitter": attempt n waits between half
//   and all of 500 ms * 2^(n-1), i.e. 250-500 ms, then 500-1000 ms. The
//   random part stops many open tabs from retrying in lockstep against a
//   server that is just recovering.
export const RETRY_POLICY = {
  maxRetries: 2,
  baseDelayMs: 500,
  maxDelayMs: 4000,
  // 0: no response (API restarting, network blip). 408/429: timeout and
  // throttling. 500: QuotesApi turns every unhandled exception into a 500,
  // and it has no database retry, so a dropped or throttled SQL connection
  // arrives here as 500. 502/503/504: proxy or host not ready.
  retryableStatuses: [0, 408, 429, 500, 502, 503, 504] as readonly number[],
} as const;

// Per-request override: { context: new HttpContext().set(MAX_RETRIES, 0) }.
export const MAX_RETRIES = new HttpContextToken<number>(() => RETRY_POLICY.maxRetries);

const RETRYABLE_METHODS = ['GET', 'HEAD'];

// Delay before retry number `attempt` (1-based).
export function retryDelayMs(attempt: number, random: () => number = Math.random): number {
  const exponential = Math.min(
    RETRY_POLICY.maxDelayMs,
    RETRY_POLICY.baseDelayMs * 2 ** (attempt - 1),
  );
  return Math.round(exponential / 2 + random() * (exponential / 2));
}

// Retry-After in ms (seconds or an HTTP date), or null when absent/invalid.
function retryAfterMs(err: HttpErrorResponse): number | null {
  const value = err.headers?.get('Retry-After');
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, seconds * 1000);
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, date - Date.now());
}

function isRetryable(req: HttpRequest<unknown>, err: unknown): err is HttpErrorResponse {
  return (
    RETRYABLE_METHODS.includes(req.method) &&
    err instanceof HttpErrorResponse &&
    RETRY_POLICY.retryableStatuses.includes(err.status)
  );
}

// Angular runs the interceptors after this one when next(req) is CALLED,
// not when it is subscribed. Re-subscribing to one next(req) would resend
// the first attempt's request, old Authorization header included. defer()
// calls next(req) again for every attempt, so authInterceptor attaches the
// token that is current at that moment (or none, if the session ended).
// Unsubscribing, e.g. switchMap moving to a newer search, cancels a pending
// backoff timer: no stale retries are sent.
export const retryInterceptor: HttpInterceptorFn = (req, next) => {
  const maxRetries = req.context.get(MAX_RETRIES);
  if (maxRetries <= 0 || !RETRYABLE_METHODS.includes(req.method)) {
    return next(req);
  }

  return defer(() => next(req)).pipe(
    retry({
      count: maxRetries,
      delay: (err: unknown, attempt: number) => {
        if (!isRetryable(req, err)) return throwError(() => err);
        const serverDelay = retryAfterMs(err);
        // A server asking for a longer pause than we are willing to wait:
        // give up now instead of hammering it.
        if (serverDelay !== null && serverDelay > RETRY_POLICY.maxDelayMs) {
          return throwError(() => err);
        }
        return timer(serverDelay ?? retryDelayMs(attempt));
      },
    }),
  );
};
