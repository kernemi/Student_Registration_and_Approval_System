# UniFlow Standalone Notification Microservice

Independent microservice (`backend/notification/`) for in-app and email notifications. It maintains its own `package.json`, `Dockerfile` (build context `./backend/notification`), TypeScript config, ESLint config, and JWT/CORS/SSL middleware with zero workspace dependency on other packages.

## Endpoints

Served under `/api/notifications` behind the gateway (Bearer token required):

| Method | Path | Auth | Result |
|---|---|---|---|
| `GET` | `/api/notifications` | any authenticated | `200` own notifications, newest first |
| `PATCH` | `/api/notifications/:id` | owner | `200` mark read (`{ "read": true }`); `403` foreign row; `404` unknown id |
| `POST` | `/api/notifications/admin/broadcast` | `admin` | `201 { sent }` create `announcement` notifications for selected user IDs |
| `GET` | `/healthz` | none | `200 { service: "notifications", status: "ok" }` |

## Event Consumption

Subscribes to Redis Pub/Sub channels:
- `payment.completed` → notifies student (in-app + email) and copies configured registrars (in-app).
- `application.reviewed` → notifies student (in-app).
- `application.submitted` → notifies configured registrars (in-app).

Deduplication uses `ON CONFLICT (event_id) DO NOTHING` so redeliveries never duplicate notifications or emails.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | dev fallback | HS256 token verification |
| `REDIS_URL` | `redis://localhost:6379` | Redis Pub/Sub broker |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` | `localhost` / `1025` / `false` | MailHog locally, Brevo (`smtp-relay.brevo.com:587`) in prod |
| `SMTP_USER` / `SMTP_PASS` | empty | SMTP auth (required for Brevo) |
| `SMTP_FROM` | `no-reply@uniflow.local` | Verified sender address |
| `REGISTRAR_USER_ID` | both seeded registrar UUIDs | Comma-separated registrar recipients |
| `NOTIFICATION_EMAILS` | `{}` | JSON map `userId -> email` |
| `NOTIFICATION_EMAIL_DOMAIN` | `students.uniflow.local` | Fallback domain |
| `CORS_ORIGIN` | `*` in Docker | Allowed browser origins |
| `PORT` | `3005` | HTTP port |

## Build & Tests

From `student-registration/`:
```bash
npm run test:notification
npm --prefix backend/notification run lint
npm --prefix backend/notification run build
```
