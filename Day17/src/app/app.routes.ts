import { ActivatedRouteSnapshot, Routes } from '@angular/router';
import { authGuard } from './auth/auth.guard';

// Each page is a route. loadComponent splits a page into its own bundle,
// downloaded the first time someone opens it.
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'quotes' },
  {
    path: 'login',
    loadComponent: () => import('./login/login.component').then((m) => m.LoginComponent),
    title: 'Sign in · Quotes',
  },
  {
    path: 'register',
    loadComponent: () =>
      import('./register/register.component').then((m) => m.RegisterComponent),
    title: 'Create an account · Quotes',
  },
  // Must stay above 'quotes', or "new" would be read as a quote id.
  {
    path: 'quotes/new',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./create-quote/create-quote.component').then((m) => m.CreateQuoteComponent),
    title: 'Add a quote · Quotes',
  },
  {
    path: 'quotes',
    loadComponent: () => import('./quotes/quotes.component').then((m) => m.QuotesComponent),
    title: 'Quotes',
    // A child route: the details open in the list page's side panel, so the
    // list keeps its page and search while quotes are opened.
    children: [
      {
        path: ':id',
        // The id comes from the path segment itself. Matrix parameters share
        // route.params with :id, so in /quotes/12;id=99 params.id is "99".
        // Route data wins over params and query when inputs are bound.
        resolve: { id: (route: ActivatedRouteSnapshot) => route.url[0].path },
        loadComponent: () =>
          import('./quote-detail/quote-detail.component').then((m) => m.QuoteDetailComponent),
        title: 'Quote details · Quotes',
      },
      // Anything longer, e.g. /quotes/12/extra. The id is fixed to undefined
      // (;id=5 or ?id=5 cannot set it), so the component shows "Invalid quote
      // link". A matcher instead of '**', because '**' would also match plain
      // /quotes.
      {
        matcher: (segments) => (segments.length ? { consumed: segments } : null),
        data: { id: undefined },
        loadComponent: () =>
          import('./quote-detail/quote-detail.component').then((m) => m.QuoteDetailComponent),
        title: 'Invalid quote link · Quotes',
      },
    ],
  },
  { path: '**', redirectTo: 'quotes' },
];
