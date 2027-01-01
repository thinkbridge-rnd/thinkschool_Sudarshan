# WebhookHub API

> **Status:** only `GET /health` exists today. Every other endpoint is **planned**, and this file is the contract to build against.

## Conventions

- JSON in camelCase. IDs are GUIDs. Times are UTC in ISO 8601.
- Errors use `application/problem+json` (RFC 9457). Validation errors also have an `errors` object with messages per field.
- Lists take `page` (default 1) and `pageSize` (default 20, maximum 100), newest first, and return `{ "items": [], "page": 1, "pageSize": 20, "totalCount": 0 }`.

**Authentication**

| Name | How | Used by |
|---|---|---|
| None | | Health, register, login |
| Refresh cookie | `HttpOnly`, `Secure`, `SameSite=Strict` cookie, path `/api/auth` | Refresh, logout |
| JWT | `Authorization: Bearer <access token>`, valid for 15 minutes | Dashboard endpoints |
| API key | `X-Api-Key: whk_...` | `POST /api/events` only |

An API key cannot read data or change settings, so a leaked key can only publish.

**Status codes that apply everywhere**

| Code | Meaning |
|---|---|
| `400` | The request is not valid |
| `401` | Credentials are missing, wrong, expired or revoked |
| `404` | Not found, **or it belongs to another user** (so nobody can test which IDs exist) |
| `429` | Too many requests; see `Retry-After` (authentication and publishing) |

The tables below list only the success code and any extra codes.

## Endpoints

### Health (implemented)

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `GET /health` | The process is running. Returns the text `Healthy` | None | `200` |

### Authentication

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `POST /api/auth/register` | Create an account | None | `201`, `409` email in use |
| `POST /api/auth/login` | Sign in | None | `200` |
| `POST /api/auth/refresh` | Get a new access token; the refresh token is replaced too | Refresh cookie | `200` |
| `POST /api/auth/logout` | Revoke the refresh token and clear the cookie | Refresh cookie | `204` |

Register and login take the same body. The password needs at least 12 characters.

```json
{ "email": "dev@example.com", "password": "a long password" }
```

Register returns `{ "id": "...", "email": "dev@example.com" }`. Login and refresh set the cookie and return:

```json
{ "accessToken": "eyJ...", "expiresInSeconds": 900 }
```

### Applications

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `POST /api/applications` | Register an application | JWT | `201`, `409` name in use |
| `GET /api/applications` | List my applications | JWT | `200` |
| `GET /api/applications/{applicationId}` | Details, including its API keys | JWT | `200` |
| `POST /api/applications/{applicationId}/api-keys` | Create an API key | JWT | `201` |
| `DELETE /api/applications/{applicationId}/api-keys/{keyId}` | Revoke a key immediately; repeating it is safe | JWT | `204` |

Create an application with `{ "name": "Quotes API" }`. Details response:

```json
{
  "id": "...",
  "name": "Quotes API",
  "createdAt": "2027-01-04T09:00:00Z",
  "apiKeys": [
    { "id": "...", "name": "production", "prefix": "whk_a1b2", "createdAt": "2027-01-04T09:05:00Z", "revokedAt": null }
  ]
}
```

The list returns the same items without `apiKeys`. Create a key with `{ "name": "production" }`. The full key is shown **only in this response**:

```json
{ "id": "...", "name": "production", "prefix": "whk_a1b2", "key": "whk_a1b2..." }
```

### Subscriptions

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `POST /api/applications/{applicationId}/subscriptions` | Add a destination | JWT | `201` |
| `GET /api/applications/{applicationId}/subscriptions` | List destinations | JWT | `200` |
| `PUT /api/applications/{applicationId}/subscriptions/{subscriptionId}` | Change the URL or event types, pause or resume | JWT | `200` |
| `DELETE /api/applications/{applicationId}/subscriptions/{subscriptionId}` | Stop using a destination; its history stays | JWT | `204` |

Request for `POST` and `PUT`:

```json
{ "url": "https://example.com/hooks", "eventTypes": ["quote.created"], "isActive": true }
```

- `url` must use HTTPS, without a user name or password in it. An address in a private network gives `400`.
- `eventTypes` needs 1 to 20 exact names, such as `quote.created`: lowercase letters, digits, `.`, `_` and `-`.

The response has the same fields plus `id` and `createdAt`. Only the `POST` response also has `signingSecret` (`whsec_...`). To change a secret, create a new subscription and delete the old one.

### Events

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `POST /api/events` | Publish an event | API key | `202`, `409`, `413` |
| `GET /api/applications/{applicationId}/events` | List events; filter with `type` | JWT | `200` |
| `GET /api/applications/{applicationId}/events/{eventId}` | One event with its data and deliveries | JWT | `200` |

```http
POST /api/events
X-Api-Key: whk_a1b2...
Idempotency-Key: quote-created-42

{ "type": "quote.created", "data": { "id": 42, "author": "Ada Lovelace" } }
```

```json
{ "id": "...", "type": "quote.created", "createdAt": "2027-01-04T10:00:00Z", "deliveryCount": 2 }
```

- `202` means the event and its deliveries are saved, not that they were delivered. `deliveryCount` is 0 if nobody subscribes to the type.
- `Idempotency-Key` is **required** (up to 100 characters). If a response gets lost, send the same request again: the first event is returned and nothing is sent twice.
- `409`: the key was already used with a different body. `413`: the body is larger than 64 KB.

The single event returns the fields above plus `data` and `deliveries`, a list of `{ id, subscriptionId, status }`.

### Deliveries

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `GET /api/applications/{applicationId}/deliveries` | List; filter with `status`, `eventId`, `subscriptionId` | JWT | `200` |
| `GET /api/applications/{applicationId}/deliveries/{deliveryId}` | One delivery | JWT | `200` |
| `GET /api/applications/{applicationId}/deliveries/{deliveryId}/attempts` | Attempt history, oldest first, not paged | JWT | `200` |
| `POST /api/applications/{applicationId}/deliveries/{deliveryId}/replay` | Try a failed delivery again | JWT | `202`, `409` not in `Failed` |

Delivery (also the replay response). `status` is `Pending`, `Processing`, `RetryScheduled`, `Delivered` or `Failed`:

```json
{
  "id": "...",
  "eventId": "...",
  "eventType": "quote.created",
  "subscriptionId": "...",
  "status": "RetryScheduled",
  "attemptCount": 2,
  "nextAttemptAt": "2027-01-04T10:00:52Z",
  "failureReason": null,
  "createdAt": "2027-01-04T10:00:00Z",
  "completedAt": null
}
```

Attempt. `outcome` is `Succeeded`, `HttpError`, `Timeout`, `NetworkError`, `BlockedAddress` or `Interrupted`. At most 1 KB of the response is kept:

```json
{
  "number": 1,
  "url": "https://example.com/hooks",
  "startedAt": "2027-01-04T10:00:01Z",
  "durationMs": 184,
  "outcome": "HttpError",
  "statusCode": 503,
  "responseBody": "Service Unavailable"
}
```

### Statistics

| Endpoint | Purpose | Auth | Codes |
|---|---|---|---|
| `GET /api/applications/{applicationId}/statistics` | Number of deliveries per status | JWT | `200` |

```json
{ "pending": 3, "processing": 1, "retryScheduled": 2, "delivered": 940, "failed": 4 }
```

## The webhook that receivers get (planned)

The format follows [Standard Webhooks](https://www.standardwebhooks.com), so receivers can use an existing library to check signatures.

```http
POST /hooks
Content-Type: application/json
webhook-id: <delivery ID>
webhook-timestamp: 1799056800
webhook-signature: v1,<base64 HMAC-SHA256>

{ "id": "<event ID>", "type": "quote.created", "createdAt": "2027-01-04T10:00:00Z", "data": { "id": 42 } }
```

- The signature covers `{webhook-id}.{webhook-timestamp}.{raw body}`. The key is the base64 part of the secret after `whsec_`.
- Receivers should check the signature, reject timestamps older than 5 minutes, and answer 2xx within 10 seconds.
- **Duplicates are possible.** `webhook-id` stays the same for retries and replays, so receivers should store it and skip IDs they already handled.
