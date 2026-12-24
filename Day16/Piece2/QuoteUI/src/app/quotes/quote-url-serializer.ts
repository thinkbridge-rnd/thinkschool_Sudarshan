import { DefaultUrlSerializer, UrlTree } from '@angular/router';

const PREFIX = '/quotes/';

// Turns the address bar text into a UrlTree, before any route is matched.
// Angular cannot parse some addresses (/quotes/50%, /quotes/%E0%A4%A) and
// falls back to '/'; it also drops everything after a double slash
// (/quotes//12). Both would silently show the list. Here the bad part is
// encoded into one ordinary segment instead, so it reaches the quotes/:id
// route, which shows "Invalid quote link".
export class QuoteUrlSerializer extends DefaultUrlSerializer {
  override parse(url: string): UrlTree {
    if (!url.startsWith(PREFIX)) return super.parse(url);
    try {
      if (!url.startsWith(PREFIX + '/')) return super.parse(url);
    } catch {
      // Not parseable: handled below.
    }
    // encodeURIComponent leaves ( and ) alone, but the router gives them meaning.
    const segment = encodeURIComponent(url.slice(PREFIX.length))
      .replaceAll('(', '%28')
      .replaceAll(')', '%29');
    return super.parse(PREFIX + segment);
  }
}
