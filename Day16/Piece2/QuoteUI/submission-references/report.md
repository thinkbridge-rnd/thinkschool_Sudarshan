# QuoteUI: report

An Angular 21 standalone, zoneless app that lists and searches quotes from the existing QuotesApi. The backend was not modified.

## 1. What the backend does today

I read these files in `../QuotesApi`: `Extensions/QuoteEndpointExtension.cs`, `Repositories/QuoteRepository.cs`, `Models/Quote.cs`, `Validators/PaginationValidators.cs`, `Program.cs`, `Properties/launchSettings.json` and `Quotes.Tests.Integration/QuoteListEndpointTests.cs`. The latest commit is `b88d355 perf: use Dapper for paginated quote reads`.

| Item | What I found |
|---|---|
| Endpoint | `GET /api/quotes?page=1&size=10`. Anonymous: no authorization is required. |
| Response | `200 OK` with a **plain JSON array**. There is no wrapper object, no total count and no paging metadata. |
| Response type | The `Quote` **entity** itself, from `Results.Ok(List<Quote>)`. There is **no DTO**. |
| JSON fields | camelCase (the ASP.NET default, confirmed by the integration test): `id`, `author`, `text`, `ownerId`, `ownerIssuer`. The UI uses only `id`, `author` and `text`. |
| Paging rules | `page` must be at least 1. `size` must be 1–100. Both default to `page=1` and `size=10`. A bad value returns `400` ValidationProblem. Results are ordered by `Id`. |
| CORS | **Not configured.** The browser blocks direct calls from `http://localhost:4200` to `http://localhost:5000`. |
| Port | `launchSettings.json` uses **5012** (http), not 5000. |

## 2. Commands used

```bash
npx -y @angular/cli@21 new quote-ui --directory . --style=css --routing=false --ssr=false --skip-git --defaults --ai-config=none
npx ng build                 # production build, output in dist/quote-ui
npx ng test --watch=false    # Vitest: 1 file, 1 test passed
```

To run it:

```bash
# Terminal 1: start the API on port 5000 without editing launchSettings
cd ../QuotesApi && dotnet run --urls http://localhost:5000
# Terminal 2: start the UI
cd QuoteUI && npm start       # http://localhost:4200
```

Versions: Angular 21.2.28, Angular CLI 21.2.34, TypeScript 5.9.3, Node 24.16.0. The Angular CLI installed globally on this machine is 22.3.0, so I scaffolded with `@angular/cli@21` to target Angular 21 as you asked.

## 3. Files I created or changed

| File | Purpose |
|---|---|
| `src/app/quotes/quote.model.ts` | The `Quote` interface: `id`, `author`, `text`. |
| `src/app/quotes/quote.service.ts` | `QuoteService`, using `HttpClient`. `getQuotes(page, size)` calls `GET /api/quotes`. |
| `src/app/quotes/quotes.component.ts` | Standalone `QuotesComponent`. It has two signals, `quotes` (API data) and `searchTerm` (user input). `filteredQuotes` is a `computed()` derived from both. An `effect()` only logs the number of matches. |
| `src/app/quotes/quotes.component.html` / `.css` | The search box and the list, written with `@if` and `@for`. |
| `src/app/quotes/quotes.component.spec.ts` | A unit test for the request URL and the filtering. It uses `HttpTestingController`, and its sample data exists only inside the test. |
| `src/app/app.ts` | The root component. It renders `<app-quotes />`. I removed the generated `app.html`, `app.css` and `app.spec.ts`. |
| `src/app/app.config.ts` | Adds `provideHttpClient(withFetch())`. |
| `proxy.conf.json` | Forwards `/api` to `http://localhost:5000` while developing. |
| `angular.json` | `serve.options.proxyConfig = "proxy.conf.json"`. |

Everything else is the standard `ng new` output.

## 4. Assumptions and decisions

1. **Base URL and the proxy.** The API sends no CORS headers, and I could not change the backend. So the service calls the relative path `/api/quotes`, and the dev server forwards it to `http://localhost:5000`. That base URL is set only in `proxy.conf.json`. For a deployed build, the API needs CORS, or the UI and the API must be served from the same origin.
2. **Port 5000.** The backend's own profile uses port 5012. Use `dotnet run --urls http://localhost:5000`, or change the target in `proxy.conf.json`.
3. **Search runs in the browser.** It covers only the page that was loaded (`page=1`, `size=10`), because the API has no search parameter. The match is case-insensitive and checks both author and text.
4. **Exactly two writable signals.** `quotes` starts as `null`, and the page shows "Loading…" until data arrives. If the request fails, the error is logged with `console.error`, the list is set to empty, and the page shows "No quotes found." I did not add a separate error signal, to keep to the two-signal design you specified.
5. **Zoneless.** This is the Angular 21 default: there is no `zone.js` dependency and no polyfill, and I did not need to call `provideZonelessChangeDetection()`.
6. **Standalone.** Every component is standalone, which is the default; there are no NgModules. I used `FormsModule` nowhere: the input is bound with `[value]` and `(input)`.
7. **No dummy quotes in the app.** All data comes from the API.

## 5. Verification

- `ng build`: succeeded. The initial bundle is 142 kB raw and 41.6 kB transferred.
- `ng test`: 1 test passed.
- **Not tested against the live API.** Nothing was listening on `localhost:5000` during this session. The API needs its SQL Server connection string, which comes from configuration or Key Vault, so I did not start it.

## 6. Navigation with Angular routing (2026-12-24)

Sections 1–5 describe the first version of the app. This section covers the routing work. The backend was not modified.

### Routes

| URL | What happens |
|---|---|
| `/` and unknown URLs | Redirect to `/quotes`. |
| `/quotes` | Quotes list, lazy loaded. The side panel shows "Pick a quote". |
| `/quotes/:id` | Quote details, lazy loaded, shown in the list page's side panel. Loads `GET /api/quotes/{id}` through `QuoteService.getQuote`. |
| `/quotes/new` | Create quote. Still protected by the existing functional `authGuard`, which redirects to `/login?returnUrl=/quotes/new`. |
| `/login` | Unchanged. |

### Invalid, missing and unknown ids

| Case | Result |
|---|---|
| No id (`/quotes`) | The list with the "Pick a quote" placeholder. |
| Not a positive whole number (`/quotes/abc`, `/quotes/0`, `/quotes/-1`) | "Invalid quote link". No details request is sent. |
| The API returns 404 | "Quote not found: Quote #N does not exist", with a link back to the list. |
| Any other failure | The existing `AppError` message, with a "Try again" button. |

### Modified files

| File | Change |
|---|---|
| `src/app/app.routes.ts` | Lazy `quotes` route with a lazy `:id` child route; redirects to `/quotes`. |
| `src/app/app.config.ts` | `withComponentInputBinding()` (route parameter to component input) and `withViewTransitions()`. |
| `src/app/quote-detail/quote-detail.component.ts` / `.html` / `.css` | Reads `id` from the route, checks it and loads the quote. Shows the messages above. Took over the mobile bottom-sheet rules from the list's CSS. |
| `src/app/quotes/quotes.component.ts` / `.html` / `.css` | Quote cards are now links to `/quotes/:id`, and the panel is a `<router-outlet>`. Shuffle picks a random quote and navigates to it. The old details state was removed. |
| `src/styles/base.css` | View transition duration; no transition when the user prefers reduced motion. |
| `src/styles/components.css` | `.card--interactive` looks the same on a link as on a button. |
| `DESIGN.md` | One accessibility line: interactive rows can be links. |
| `src/app/quote-detail/quote-detail.component.spec.ts` | New: tests for the routes, invalid ids, 404, retry and cancelled requests. |
| `src/app/quotes/quotes.component.spec.ts` | Details tests moved to the new file; shuffle tests updated. |

Not changed: `QuoteService`, `authGuard`, and the error, retry and auth interceptors. `quotes.component.html` and `quotes.component.css` already had uncommitted edits (the lead text and `line-clamp`), which were kept.

### Commands

```bash
npx ng build                 # succeeded; quotes-component and quote-detail-component are separate lazy chunks
npx ng test --watch=false    # 6 files, 83 tests passed (74 before this change)
npm start                    # run the app at http://localhost:4200
```

The app was also checked in headless Chrome at 1280 px and 390 px wide, using the dev server and the hosted API with GET requests only: open a quote, shuffle, Back, invalid id, unknown id, and the guard redirect.

### Assumptions

1. **Details stay in the side panel.** `quotes/:id` is a child of `quotes`, not a separate full page. This keeps the current design, and the list keeps its page and search while quotes are opened.
2. **The create-quote route keeps its URL**, `/quotes/new`. It is declared before `quotes`, so "new" is never read as an id.
3. **Shuffle sends two requests**: one to pick a random row, one to load it by id through the details route.
4. **A page reload shows a new random part of the list**, as before. The open quote is kept, because it is in the URL. A reload still signs the user out, because the token is held in memory only.
5. **View transitions** need browser support. Other browsers change route without the animation.
6. **The `Author` query parameter is not used.** The existing search box already matches author and text through `search`.
7. **The hosted API can be slow to wake.** The first request took about 33 seconds during testing; later ones were fast. The list shows its loading state meanwhile.

### Not tested

Signing in and creating a quote against the live API, because that needs an account and writes data. The existing unit tests cover both.

## 7. Message for malformed quote URLs (2026-12-24)

Section 6 handled a bad id such as `/quotes/abc`, but other malformed quote URLs still redirected to the list without explanation. They now show "Invalid quote link" in the side panel, with a "Back to all quotes" button. No details request is sent.

| URL | Why it was redirected | Fix |
|---|---|---|
| `/quotes/12/extra` | No child route matched, so the `**` redirect did. | A second child route in `app.routes.ts` matches longer paths and shows the message. |
| `/quotes/50%`, `/quotes/%E0%A4%A`, `/quotes/(12`, `/quotes//12` | Angular's router could not parse the URL and fell back to `/`, or dropped the part after `//`. | `QuoteUrlSerializer` encodes the bad part into one segment, so it reaches `quotes/:id`. |

**Files:** new `src/app/quotes/quote-url-serializer.ts`; changed `app.routes.ts`, `app.config.ts`, `quote-detail.component.html` and `quote-detail.component.spec.ts`.

**Checks:** `npx ng build` succeeded, and `npx ng test --watch=false` passed (6 files, 89 tests). Each URL above and its back link were also checked in headless Chrome.

**Notes**

- For URLs the router cannot parse, the address bar shows the encoded form, e.g. `/quotes/50%25`.
- The dev server itself answers 500 to a direct request for `/quotes/50%` or `/quotes/%E0%A4%A`, before the app loads. Those two were checked by changing the URL inside the running app. A production host may also refuse them.
- Unknown URLs outside `/quotes/`, such as `/unknown`, still redirect to the list.

## 8. State management with QuotesStore (2026-12-24)

The state of the quotes list moved out of `QuotesComponent` into a new service, `QuotesStore`, built with Angular signals and `computed()`. The UI behaves as before. No NgRx or other package was added, and the backend was not modified.

### Who does what

| Part | Responsibility |
|---|---|
| `QuoteService` (unchanged) | HTTP calls only. |
| `QuotesStore` (new) | List state: quotes, loading, error, paging and search. Decides when to call `QuoteService`. |
| `QuotesComponent` | View only: scrolling, the details outlet, and shuffle. |

- **Signals:** `quotes`, `loading`, `error`, `offset`, `searchTerm`, `activeSearch`. The writable versions are private, so components can only read them.
- **Computed:** `searchPending`, `isSearching`, `hasNextPage`.
- **Methods:** `next`, `previous`, `loadAt`, `retry`, `onSearchInput`, `applySearch`.
- **Concurrent updates:** every list request goes through one RxJS `switchMap`. A newer request cancels the older one, so an old response can never replace a newer one.

### Modified files

| File | Change |
|---|---|
| `src/app/quotes/quotes.store.ts` | New. The list state and request logic, moved from the component. |
| `src/app/quotes/quotes.store.spec.ts` | New. The existing list tests, moved here, plus new error and concurrency tests. |
| `src/app/quotes/quotes.component.ts` | List state removed; provides and uses `QuotesStore`. |
| `src/app/quotes/quotes.component.html` | Reads list state from `store`. No visual change. |
| `src/app/quotes/quotes.component.spec.ts` | Keeps the shuffle tests; new tests for what the page shows. |

### Tests

| Case | Covered by |
|---|---|
| Loading | Set while a request runs; old quotes stay on screen; skeletons on first load; dimmed list while paging. |
| Error | Message set and list cleared; "Try again" repeats the failed request; one failed page fails the whole range. |
| Empty response | Empty list and empty search are not errors, and each has its own message. |
| Concurrent updates | Latest of several quick requests wins; a two-page range is cancelled as a whole; search replaces paging; leaving the page cancels the request. |

### Commands

```bash
npx ng build                 # succeeded
npx ng test --watch=false    # 7 files, 107 tests passed (98 before this change)
```

The app was also checked in headless Chrome against the hosted API, with GET requests only: paging, search, empty search, clearing the search, API unreachable then "Try again", opening a quote, and shuffle.

### Assumptions

1. **One store per visit.** `QuotesComponent` provides the store instead of `providedIn: 'root'`. A shared store would keep the old list after leaving the page, which would change today's behaviour (a new random position on each visit).
2. **Shuffle stays in the component.** It does not change the list; it picks a quote and navigates to it.
3. **Quote details stay in `QuoteDetailComponent`,** because the request was about list state.
