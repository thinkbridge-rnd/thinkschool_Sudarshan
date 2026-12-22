# Piece 1: quotes list and quote details

The QuoteUI app now has a paged quote list and a details panel. Clicking a quote fetches its details from `GET /api/quotes/{id}`. The app is still standalone and zoneless. I extended the existing `QuoteService`, and the backend is unchanged.

## 1. What the backend does

I read the code in `../QuotesApi` at commit `b88d355` (`Extensions/QuoteEndpointExtension.cs`, `Repositories/QuoteRepository.cs`, `Models/Quote.cs`, `Validators/PaginationValidators.cs`). I also called the running API on `localhost:5000`.

| Request | Response |
|---|---|
| `GET /api/quotes?page=1&size=10` | `200`, a plain JSON array of `{ id, author, text, ownerId, ownerIssuer }`. There is no wrapper and no total count. |
| `GET /api/quotes?page=5000&size=10` (past the last page) | `200` with `[]`. This is the empty case. |
| `GET /api/quotes?page=0&size=10` | `400` `application/problem+json` with `errors.page` / `errors.size`. |
| `GET /api/quotes/1`, and also `/api/quotes/1/` | `200`, a single quote object. |
| `GET /api/quotes/99999999` | `404` with **no body**. This is the empty case for details. |

There is **no DTO**: both endpoints return the `Quote` entity itself, in camelCase. `ownerId` and `ownerIssuer` can be `null` (for example on id 39001). The UI uses only `id`, `author` and `text`. The API has no CORS, so the UI still reaches it through the dev-server proxy (`/api` → `http://localhost:5000`).

## 2. Files

| File | Status | What it does |
|---|---|---|
| `src/app/quotes/quote.service.ts` | modified | Adds `getQuote(id)`, which calls `GET /api/quotes/{id}`. Adds `describeHttpError()`, which turns a failed request into a message: status 0 means "Cannot reach the Quotes API", a 400 shows the validation messages, any other status shows "HTTP n". |
| `src/app/quotes/quotes.component.ts` | modified | The list and the details flow. It holds separate signals for each:<br>• list: `quotes`, `listLoading`, `listError`, plus `page`<br>• details: `selectedQuote`, `detailLoading`, `detailError`, plus `selectedId`<br>Two `switchMap` pipelines (`page$` and `select$`) load the data. The `searchTerm` / `filteredQuotes` `computed()` and the logging-only `effect()` are kept from before. |
| `src/app/quotes/quotes.component.html` / `.css` | modified | Two columns: the list, with search and a Previous/Next pager, and the details panel. Loading, error (with a Retry button), an empty page and no search matches each show a different message. |
| `src/app/quote-detail/quote-detail.component.ts` / `.html` / `.css` | **new** | Standalone component that only displays. Its inputs are `quote`, `loading` and `error`. It shows "Loading…", the error, the quote, or "Quote not found". |
| `src/app/quotes/quotes.component.spec.ts` | modified | 6 tests, covered in section 5. |
| `piece1.md` | **new** | This file. |

These are unchanged: `quote.model.ts`, `app.ts`, `app.config.ts` (`provideHttpClient(withFetch())`, with no zone.js), `proxy.conf.json` and `angular.json`.

## 3. How it works

**Race condition.** Each click calls `select(id)`, which pushes the id into the `select$` Subject. The pipeline is `tap(set loading) → switchMap(id => getQuote(id) …)`. When a new id arrives, `switchMap` unsubscribes from the previous request, and HttpClient aborts it. A slower, older response therefore never reaches the signals: the details shown are always those of the quote selected last. The list uses the same pattern (`page$` + `switchMap`), so clicking Next quickly cannot show an older page either. The test `keeps only the last selected quote…` asserts that the first request is cancelled.

**Empty responses and failures are handled differently.**

| Case | Signals afterwards | What the user sees |
|---|---|---|
| List `200 []` | `quotes=[]`, `listError=null` | "No quotes on page N." Next is disabled. |
| List fails (network, 4xx, 5xx) | `listError` holds a message | The message in red, and a Retry button. |
| Details `404` | `selectedQuote=null`, `detailError=null` | "Quote not found. It may have been deleted." |
| Details fail (network, 5xx, …) | `detailError` holds a message | The message in red. |

Each request is turned into a `Result` (`{data, error}`) inside the `switchMap`, using `catchError`. The outer stream therefore never errors and keeps working after a failure.

**Signal rules.** All signal writes happen in `tap`/`subscribe` callbacks or in click handlers. The only `effect()` logs search matches and writes nothing.

## 4. Commands

```bash
npx ng build                  # succeeded: initial bundle 154.21 kB raw, 45.13 kB transferred
npx ng test --watch=false     # Vitest: 6 of 6 tests passed
npx ng serve --port 4300      # run temporarily to check the proxy against the live API, then stopped
curl "http://localhost:4300/api/quotes?page=1&size=3"       # 200, live quotes
curl "http://localhost:4300/api/quotes/2"                   # 200
curl "http://localhost:4300/api/quotes/99999999"            # 404
curl "http://localhost:4300/api/quotes?page=3901&size=10"   # 200, ids from 39001
```

To run it: start the API on port 5000, then run `npm start` and open `http://localhost:4200`.

## 5. Tests

These are in `quotes.component.spec.ts`. The responses come from `HttpTestingController` and exist only in the tests.

1. Page 1 is requested with size 10, and the search filters by author or text.
2. An empty page is treated as empty, not as an error.
3. A list `500` puts a message in `listError`.
4. A details `404` gives not found, with no error.
5. An unreachable API (status 0) puts "Cannot reach…" in `detailError`.
6. Selecting quotes quickly: the first request is cancelled and only quote 2 is shown.

## 6. Assumptions

1. **Page size is fixed at 10.** The API sends no total count, so Next is enabled only while a page comes back full. If the last page holds exactly 10 quotes, clicking Next shows the "No quotes on page N" message, which is handled.
2. **Search covers the loaded page only.** The API has no search parameter, and with about 39,000 rows the app does not load them all.
3. **Details come from the API on every click,** even though the list row already holds the same fields. This is what you asked for, and it shows changes such as deletion: a quote deleted since the list loaded gives "not found".
4. **The details component only displays.** The list component owns the `select$` + `switchMap` pipeline, so no signal is written from an `effect()`. The alternative, `toObservable(input)` inside the details component, would write signals from an effect.
5. **Changing the page keeps the current selection.** The details panel can show a quote that is not on the visible page.
6. **No dummy data.** The app shows only API data. The objects in the spec are test responses.
7. **The base URL is set only in `proxy.conf.json`** (`http://localhost:5000`), and is used only by the dev server. A deployed build needs CORS on the API, or the UI and API served from the same origin.
