# WebhookHub design

**Status:** the solution structure, boundary tests and CI exist. Everything else on this page is **planned** ([API](docs/API.md)).

**Problem.** Every application that sends webhooks has to build retries, crash recovery, signing and monitoring again. WebhookHub does this once: an application publishes an event, and WebhookHub delivers it to every subscribed URL and shows what happened.

## Architecture

One ASP.NET Core process and one SQL Server database. Each module has its own schema and `DbContext`.

```mermaid
flowchart LR
    Client["Client app, e.g. Quotes API"] -- "API key" --> Api
    Web["Angular dashboard"] -- "JWT" --> Api
    subgraph Host["WebhookHub process"]
        Api["API host"] --> Identity & Subscriptions & Delivery
        Subscriptions -- "contract" --> Identity
        Delivery -- "contract" --> Identity & Subscriptions
        Worker["Delivery worker, part of Delivery"]
    end
    Identity & Subscriptions & Delivery --> Db[("SQL Server")]
    Worker -- "claim and save result" --> Db
    Worker -- "signed HTTPS POST" --> Dest["Destination URLs"]
```

| Module (bounded context) | Owns |
|---|---|
| Identity | Users, refresh tokens, applications, API keys |
| Subscriptions | Destination URLs, event types, signing secrets |
| Delivery | Events, deliveries, attempts, worker, statistics |

Each module is one project with the folders `Domain`, `Application`, `Infrastructure`, `Endpoints` and `Contracts`. Only `Contracts` is public to other modules.

## Core aggregate: WebhookDelivery

One event going to one destination, with its attempts.

- `Pending → Processing → Delivered | RetryScheduled | Failed`
- `RetryScheduled → Processing` when the retry is due; `Failed → Pending` on manual replay

**Rules**
1. An event and all its deliveries are saved in one transaction, before `202`.
2. Deliveries are independent. One destination may use only a few worker slots at a time, so a slow one cannot block the rest.
3. 2xx means delivered. Timeouts, network errors, 408, 429 and 5xx are retried. Other answers, including redirects, fail at once.
4. There are at most 6 attempts over about an hour: 10 s, then 4 times longer each time, ±20% jitter.
5. Only `Failed` can be replayed. Replay keeps the history and the webhook ID, and allows 6 new attempts.
6. The URL and secret are read at send time, so a corrected URL works on replay. If the subscription is paused or deleted, the delivery fails with that reason.
7. Users see only their own applications. Anything else returns `404`.

## Asynchronous flow

1. **Accept:** check the API key and `Idempotency-Key`, find matching subscriptions, save, return `202`.
2. **Claim:** the worker takes due rows with one atomic `UPDATE` (`READPAST`), only as many as it has free slots. It sets `Processing`, a 60 s lease and the attempt count.
3. **Send:** sign and POST with a 10 s timeout, outside any transaction.
4. **Save:** store the attempt and new state together. A row version rejects a worker that lost its lease.

| Crash | Result |
|---|---|
| Before `202` | Nothing or everything was saved. The client retries with the same key. |
| Before or during sending | The lease expires. The attempt is recorded as interrupted and retried. |
| After sending, before saving | Same, so the receiver **may get a duplicate**. It removes it using `webhook-id`. |

On shutdown the worker stops claiming and lets running requests finish (30 s limit).

## Decisions and trade-offs

| Decision | Why | Cost |
|---|---|---|
| Events and deliveries share one module | Rule 1 needs one transaction | One larger module |
| The deliveries table **is** the outbox | A pending row already is durable work to do | The worker polls (every second) |
| No Azure Service Bus | SQL must hold state and retry times anyway; a broker adds a second system to keep in sync | Limited by SQL throughput. Revisit if polling becomes the bottleneck |
| No Polly for deliveries | In-memory retries are lost in a crash and missing from the history | Our own small retry policy |
| Worker runs inside the API | One thing to run; claiming is safe with several instances | API and worker scale together |
| One project per module | 3 projects instead of 12 | Layers are checked by tests, not the compiler |
| API keys stored as SHA-256 hashes | Keys are long and random, so a slow hash adds nothing | A lost key must be replaced |
| Signing secrets encrypted, not hashed | They are needed to compute the HMAC | The encryption keys must be kept safe, outside the database |
| SSRF check when connecting, not only when saving | DNS can change later. Private addresses and redirects are blocked | Internal destinations are impossible |

**Not in scope:** ordering guarantees, event type wildcards, teams and data retention.
