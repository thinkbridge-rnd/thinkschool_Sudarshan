import { HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { toAppError } from './app-error';

// Converts every failed request into an AppError (see app-error.ts), after
// retries are exhausted. It must be the OUTERMOST interceptor: the ones
// inside it (retry, auth) still need the raw HttpErrorResponse to read the
// status code and headers.
export const errorInterceptor: HttpInterceptorFn = (req, next) =>
  next(req).pipe(catchError((err: unknown) => throwError(() => toAppError(err))));
