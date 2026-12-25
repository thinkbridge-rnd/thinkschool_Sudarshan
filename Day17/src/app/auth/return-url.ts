import { ActivatedRoute } from '@angular/router';

// Where to go after signing in or registering: the page authGuard sent the
// user from (?returnUrl=/quotes/new), else home. Only paths inside this app
// are accepted ("/x", not "//evil.com"), so a crafted link cannot send the
// user to another site.
export function safeReturnUrl(route: ActivatedRoute): string {
  const url = route.snapshot.queryParamMap.get('returnUrl');
  return url?.startsWith('/') && !url.startsWith('//') ? url : '/';
}
