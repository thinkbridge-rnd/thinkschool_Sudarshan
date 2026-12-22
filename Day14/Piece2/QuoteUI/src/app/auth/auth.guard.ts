import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';

// Route guard: opens the page only when an access token is in memory.
// Otherwise it redirects to /login?returnUrl=<this page>, so the user comes
// back here after signing in. Usage: { path: ..., canActivate: [authGuard] }
export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(AuthService).accessToken()) {
    return true;
  }
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};
