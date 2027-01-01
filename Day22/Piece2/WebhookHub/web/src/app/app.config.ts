import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    // Reports errors that happen outside Angular, which would otherwise be missed.
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
  ],
};
