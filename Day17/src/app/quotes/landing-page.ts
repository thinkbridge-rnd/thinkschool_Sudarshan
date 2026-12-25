// The script in index.html picks the random landing page and preloads its
// quotes while the app is still downloading. Asking for the same page here
// lets the browser reuse that response instead of sending a second request.
// If there was no preload, the app simply picks a page itself.
interface PreloadWindow {
  landingQuotesPage?: number;
}

// The preloaded page number, once: later visits get a new random page.
export function takePreloadedPage(): number | undefined {
  const target = window as PreloadWindow;
  const page = target.landingQuotesPage;
  delete target.landingQuotesPage;
  return page;
}
