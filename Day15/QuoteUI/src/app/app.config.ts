import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { apiInterceptors } from './core/http';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // Every HttpClient request goes through apiInterceptors: errors become
    // AppError, transient GET failures are retried, the Bearer token is added.
    provideHttpClient(withFetch(), withInterceptors(apiInterceptors)),
  ],
};
