import { Component, inject } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { AuthService } from './auth/auth.service';

// App shell: header / main / footer. Pages (see app.routes.ts) render in
// <router-outlet> inside <main> and inherit the layout; their links go in
// .app-nav. routerLink navigates without reloading the page.
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  template: `
    <div class="app-shell">
      <header class="app-header">
        <div class="container app-header__inner">
          <a class="brand" routerLink="/" aria-label="Quotes, home">
            <span class="brand__mark" aria-hidden="true"></span>
            Quotes
          </a>
          <nav class="app-nav" aria-label="Main">
            @if (auth.isAuthenticated()) {
              <a class="btn btn--ghost btn--sm" routerLink="/quotes/new">Add quote</a>
              <button
                class="btn btn--ghost btn--sm"
                type="button"
                [title]="'Signed in as ' + auth.userEmail()"
                (click)="logout()"
              >
                Sign out
              </button>
            } @else {
              @if (auth.sessionExpired()) {
                <span class="error-text" role="status">Session expired</span>
              }
              <a class="btn btn--ghost btn--sm" routerLink="/login">Sign in</a>
              <a class="btn btn--ghost btn--sm" routerLink="/register">Register</a>
            }
          </nav>
        </div>
      </header>

      <main class="app-main container">
        <router-outlet />
      </main>

      <footer class="app-footer">
        <div class="container">Words worth keeping.</div>
      </footer>
    </div>
  `,
})
export class App {
  protected readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected logout(): void {
    this.auth.logout();
    this.router.navigateByUrl('/');
  }
}
