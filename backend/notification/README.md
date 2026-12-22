# UniFlow Standalone Notification Microservice

Independent, standalone microservice (`notification/`) for in-app and email
notifications. It has its own `package.json`, `Dockerfile` (build context
`./notification`), TypeScript config, ESLint config, and JWT verification
middleware, with zero workspace dependency on `backend/` or `front/`.

## Endpoints

All routes are served under `/api/notifications` behind the gateway and require
a Bearer token. Users only ever read or update their own rows.

| Method | Path | Result |
|---|---|---|
| `GET` | `/api/notifications` | `200` own notifications, newest first |
| `PATCH` | `/api/notifications/:id` | `200` updated row; `400` invalid body; `403` another user's row; `404` unknown id |
| `GET` | `/healthz` | `200 { service: "notifications", status: "ok" }` |

Mark-read body: `{ "read": true }` (matches the OpenAPI `enum: [true]`).

Errors use the shared contract: `{ error: { code, message, details? } }`.

## Event consumption

`src/events/redisSubscriber.ts` subscribes to both channels and hands each raw
message to `NotificationProcessor.ingest`, which:

1. parses and validates the payload (unknown channel, bad JSON, missing or
   extra fields are logged and discarded — Requirements 6.5, 7.3);
2. builds the message and inserts it with `ON CONFLICT (event_id) DO NOTHING`
   (the unique `event_id` is the exactly-once gate — Requirement 7.3);
3. sends one email for `payment.completed` only, after the row is durable. A
   mail failure is logged and never rolls back the in-app notification.

Replaying the same event any number of times produces one notification and one
email (Properties 11 and 12 in `tests/properties.test.ts`).

## Email

`nodemailer` talks to `SMTP_HOST`/`SMTP_PORT` (MailHog at `mailhog:1025` in
compose). The event payload deliberately carries no address, so
`NOTIFICATION_EMAILS` maps the synthetic seeded student ids to mailboxes:

```json
{"11111111-1111-4111-8111-111111111111":"student1@example.com"}
```

Unknown ids fall back to a deterministic
`student-<id-prefix>@NOTIFICATION_EMAIL_DOMAIN` address. MailHog's UI is at
<http://localhost:8025>.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `JWT_SECRET` | dev fallback | Verifies portal tokens |
| `PORT` | `3005` | HTTP port |
| `REDIS_URL` | `redis://localhost:6379` | Pub/Sub broker |
| `SMTP_HOST` / `SMTP_PORT` | `localhost` / `1025` | MailHog SMTP |
| `SMTP_FROM` | `no-reply@uniflow.local` | Envelope sender |
| `NOTIFICATION_EMAILS` | `{}` | studentId → email JSON map |
| `NOTIFICATION_EMAIL_DOMAIN` | `students.uniflow.local` | Fallback domain |

## Tests

```bash
cd notification
npm install
npm run lint
npm test
npm run build
```

- `notifications.api.test.ts` — list/own-only/mark-read/validation.
- `consumer.test.ts` — payment and review consumption, dedup, mail failure,
  malformed payloads.
- `properties.test.ts` — Property 11 (redelivery) and Property 12 (ordering),
  plus AsyncAPI contract sync.
- `health.test.ts` — health probe.


