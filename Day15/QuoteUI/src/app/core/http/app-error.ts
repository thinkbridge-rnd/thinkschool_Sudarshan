import { HttpErrorResponse } from '@angular/common/http';

// RFC 9457 problem document, as QuotesApi sends it with
// Content-Type application/problem+json. Examples we verified:
//   500 (ExceptionMiddleware): { type?, title: "Internal Server Error",
//        status: 500, detail: "An unexpected error occurred.", instance }
export interface ProblemDetails {
  type?: string;
  title?: string;
  status?: number;
  detail?: string;
  instance?: string;
}

// Results.ValidationProblem(...), for example GET /api/quotes?page=0&size=101:
//   { type: "https://tools.ietf.org/html/rfc9110#section-15.5.1",
//     title: "One or more validation errors occurred.", status: 400,
//     errors: { page: ["Page must be at least 1."],
//               size: ["Size must be between 1 and 100."] } }
export interface ValidationProblemDetails extends ProblemDetails {
  errors: Record<string, string[]>;
}

export type AppErrorKind =
  | 'network' // status 0: API down, offline, CORS/proxy failure
  | 'validation' // 400 ValidationProblemDetails: has field errors
  | 'bad-request' // other 400s: plain-string body, empty body
  | 'unauthorized' // 401
  | 'forbidden' // 403
  | 'not-found' // 404
  | 'conflict' // 409
  | 'server' // 5xx
  | 'unknown'; // anything else, including non-HTTP errors

// Messages shown when the response does not carry a better one.
const DEFAULT_MESSAGES: Record<AppErrorKind, string> = {
  network: 'Cannot reach the Quotes API. Is it running on localhost:5000?',
  validation: 'Some values were not accepted. Please check them and try again.',
  'bad-request': 'The request was not valid.',
  unauthorized: 'Please sign in to continue.',
  forbidden: 'You do not have permission to do that.',
  'not-found': 'That item could not be found.',
  conflict: 'That conflicts with existing data. Please refresh and try again.',
  server: 'The server ran into a problem. Please try again in a moment.',
  unknown: 'Something went wrong. Please try again.',
};

// The one error type the app works with. Every failed HttpClient request
// reaches components as an AppError (see errorInterceptor), so components
// check `kind` and read `message` / `fieldErrors` instead of parsing
// status codes and response bodies themselves.
export class AppError extends Error {
  override readonly name = 'AppError';

  constructor(
    readonly kind: AppErrorKind,
    // HTTP status, or 0 when no response arrived (and for non-HTTP errors).
    readonly status: number,
    // Safe to show to the user.
    message: string,
    // Field name (camelCase) -> messages, from ValidationProblemDetails.
    readonly fieldErrors: Readonly<Record<string, readonly string[]>> = {},
    // The parsed problem document, when the API sent one.
    readonly problem?: ProblemDetails,
  ) {
    super(message);
  }

  // Messages for fields this screen does not show, so none get lost.
  messagesExcept(shownFields: readonly string[]): string[] {
    return Object.entries(this.fieldErrors)
      .filter(([field]) => !shownFields.includes(field))
      .flatMap(([, messages]) => messages);
  }
}

// Turns anything thrown by an HTTP call into an AppError. Safe to call more
// than once: an AppError is returned unchanged.
export function toAppError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (!(err instanceof HttpErrorResponse)) {
    return new AppError('unknown', 0, DEFAULT_MESSAGES.unknown);
  }

  const status = err.status;
  const body: unknown = err.error;
  const kind = kindFor(status);

  if (kind === 'network') {
    return new AppError('network', 0, DEFAULT_MESSAGES.network);
  }

  if (isValidationProblem(body)) {
    const fieldErrors = normalizeFieldErrors(body.errors);
    const messages = Object.values(fieldErrors).flat();
    return new AppError(
      'validation',
      status,
      messages.length ? messages.join(' ') : (body.title ?? DEFAULT_MESSAGES.validation),
      fieldErrors,
      body,
    );
  }

  const problem = isProblemDetails(body) ? body : undefined;
  return new AppError(kind, status, messageFor(kind, body, problem), {}, problem);
}

function kindFor(status: number): AppErrorKind {
  if (status === 0) return 'network';
  if (status === 400) return 'bad-request';
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not-found';
  if (status === 409) return 'conflict';
  if (status >= 500) return 'server';
  return 'unknown';
}

function messageFor(kind: AppErrorKind, body: unknown, problem?: ProblemDetails): string {
  // 5xx: never show server internals; the text is ours.
  if (kind === 'server') return DEFAULT_MESSAGES.server;
  // A plain JSON string, e.g. the auth endpoints' 400 "Email and password are required."
  if (typeof body === 'string' && body.trim()) return body.trim();
  // A 4xx problem document: its detail, else its title.
  if (problem?.detail?.trim()) return problem.detail.trim();
  if (problem?.title?.trim()) return problem.title.trim();
  // Empty body (e.g. 400 for page=abc, 401, 403, 404): our text.
  return DEFAULT_MESSAGES[kind];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProblemDetails(body: unknown): body is ProblemDetails {
  return (
    isRecord(body) &&
    (typeof body['title'] === 'string' ||
      typeof body['detail'] === 'string' ||
      typeof body['type'] === 'string')
  );
}

// An "errors" object is enough: field messages are kept even if a proxy or
// a future API version drops title/type.
function isValidationProblem(body: unknown): body is ValidationProblemDetails {
  return isRecord(body) && isRecord(body['errors']);
}

// Keys as camelCase ("Author" -> "author") so a server-side naming change
// does not detach messages from their fields. Only string messages are kept.
function normalizeFieldErrors(errors: Record<string, unknown>): Record<string, string[]> {
  const result: Record<string, string[]> = {};
  for (const [key, value] of Object.entries(errors)) {
    const messages = (Array.isArray(value) ? value : [value]).filter(
      (m): m is string => typeof m === 'string' && m.trim() !== '',
    );
    if (!messages.length) continue;
    const field = key.charAt(0).toLowerCase() + key.slice(1);
    result[field] = [...(result[field] ?? []), ...messages];
  }
  return result;
}
