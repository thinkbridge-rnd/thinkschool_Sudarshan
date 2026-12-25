import { HttpInterceptorFn } from '@angular/common/http';
import { InjectionToken, inject } from '@angular/core';
import { environment } from '../../../environments/environment';

// Where /api requests go: '' keeps them on this origin (development).
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL', {
  factory: () => environment.apiBaseUrl,
});

// Sends relative /api requests to the gateway. It must be the INNERMOST
// interceptor, so the others (and the services) only ever see /api/... URLs;
// authInterceptor uses that prefix to decide where the token may go.
export const baseUrlInterceptor: HttpInterceptorFn = (req, next) => {
  const baseUrl = inject(API_BASE_URL);
  return next(
    baseUrl && req.url.startsWith('/api/') ? req.clone({ url: baseUrl + req.url }) : req,
  );
};
