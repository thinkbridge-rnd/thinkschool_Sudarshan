# WebhookHub

WebhookHub is a reusable webhook delivery platform. Developers register their applications, choose which URLs receive which events, and publish each event once. WebhookHub is responsible for delivering it, retrying failures, recording every attempt and replaying what failed.

> **Status: foundation only.** The solution structure, boundary tests and CI exist. The features below are planned and do not work yet. See the [roadmap](#implementation-roadmap).

## Problem statement

Sending a webhook looks like one HTTP request, but doing it reliably is harder. Receivers go offline or answer slowly, the sender can crash halfway, and someone has to find out what was not delivered. Today every application has to build its own retries, crash recovery, signing and monitoring.

WebhookHub solves this once, in one place, so that applications only need to publish their events.

## Features

| Feature | Status |
|---|---|
| Modular solution with tests that guard the module and layer boundaries | Implemented |
| API host with a health endpoint, `GET /health` | Implemented |
| Angular project with a placeholder page | Implemented |
| CI that builds and tests the backend and frontend | Implemented |
| Accounts, applications, and API keys that can be revoked | Planned |
| Webhook destinations subscribed to specific event types | Planned |
| Event publishing that is safe to repeat and saved before it is accepted | Planned |
| Independent delivery per destination, with retries (exponential backoff and jitter) | Planned |
| Recovery of deliveries after a crash | Planned |
| Attempt history and manual replay of failed deliveries | Planned |
| HMAC signatures and SSRF protection | Planned |
| Dashboard with successful, pending and failed deliveries | Planned |

Delivery will be **at least once**: a receiver can get the same webhook twice and removes duplicates using the `webhook-id` header.

## Technology stack

| Area | In use | Planned |
|---|---|---|
| Backend | .NET 10, ASP.NET Core | Entity Framework Core, JWT authentication, `BackgroundService` worker |
| Database | SQL Server 2022, only in a test container | SQL Server as the application database |
| Frontend | Angular 21, TypeScript | Dashboard screens |
| Testing | xUnit, NetArchTest, Testcontainers, Vitest | Load tests |
| Operations | GitHub Actions | OpenTelemetry, deployment |

Azure Service Bus and Polly are left out of the delivery flow on purpose. [DESIGN.md](DESIGN.md#decisions-and-trade-offs) explains why.

## Solution layout

```text
WebhookHub.slnx
Directory.Build.props            settings shared by all .NET projects
src/
  WebhookHub.Api/                host: starts the app and connects the modules
  Modules/
    WebhookHub.Identity/         users, applications, API keys
    WebhookHub.Subscriptions/    destinations     -> uses Identity
    WebhookHub.Delivery/         events, delivery -> uses Identity, Subscriptions
tests/
  WebhookHub.UnitTests/          domain rules and architecture tests
  WebhookHub.IntegrationTests/   the running API and a real SQL Server
web/src/app/
  core/                          sign-in, HTTP and shared code
  features/                      one folder per screen area
docs/
.github/workflows/ci.yml
```

Every module has the same folders:

| Folder | Contains | May use |
|---|---|---|
| `Domain` | Aggregates and business rules | Nothing else |
| `Application` | Use cases and the interfaces they need | `Domain` |
| `Infrastructure` | EF Core, HTTP, background worker | `Application`, `Domain` |
| `Endpoints` | HTTP endpoints | `Application` |
| `Contracts` | The only types other modules may use | Nothing else |

Keep types `internal` unless they are in `Contracts`. Then the compiler stops other modules from using them, and `ArchitectureTests` fails if a type becomes public by mistake or `Domain` or `Application` uses an outer layer.

Do not name a class `Application`: it clashes with the `Application` namespace. The planned entity is called `ClientApp`.

## Setup

You need:

- .NET 10 SDK
- Node.js 24
- Docker, only for the integration tests

The API does not use a database yet, so there is nothing to configure.

**Run the API** at http://localhost:5080/health:

```bash
dotnet run --project src/WebhookHub.Api
```

**Run the web app** at http://localhost:4200, in a second terminal:

```bash
cd web
npm ci
npm start
```

If port 4200 is already in use, run `npm start -- --port 4300`. The development server forwards `/api` to the API, so the browser sees one origin and CORS is not needed.

**Run the tests:**

```bash
dotnet test tests/WebhookHub.UnitTests
dotnet test tests/WebhookHub.IntegrationTests   # needs Docker

cd web
npm test -- --watch=false
```

## Implementation roadmap

1. **Architecture and solution scaffolding (implemented).** Design, API contract, module projects, boundary tests, Angular project and CI.
2. **Identity, authentication and application management (planned).** Register, login, refresh and logout. Applications, API keys and the check that users see only their own data.
3. **Webhook subscriptions and event ingestion (planned).** Destinations and event types. Publishing with a required `Idempotency-Key`, saving the event and its deliveries in one transaction before `202 Accepted`.
4. **Reliable asynchronous delivery, concurrency and crash recovery (planned).** A background worker that claims deliveries with a lease, sends them in parallel, retries temporary failures, recovers after a crash and shuts down cleanly.
5. **Security, failure handling and manual replay (planned).** HMAC signatures, encrypted signing secrets, rate limits, and SSRF checks when saving and when connecting. Clear failure reasons and replay of failed deliveries. Tests may allow a local receiver through a setting that is empty by default.
6. **Angular dashboard and observability (planned).** Screens for applications, subscriptions, deliveries, attempts and replay. Delivery counts, structured logs, and OpenTelemetry traces and metrics.
7. **External application integration, load testing and deployment (planned).** The Quotes API becomes the first client and publishes through its own outbox, so that no event is lost. Load tests measure the limits of the SQL-based queue before deployment.

## Documentation

- [DESIGN.md](DESIGN.md): architecture, business rules, asynchronous flow and trade-offs
- [docs/API.md](docs/API.md): planned endpoints and the format of outgoing webhooks
