# Provided and required interfaces

Every deployable component below has at least one documented provided and one
documented required interface (Requirements 9.1). Routes are served through the
Nginx gateway unless marked **internal**. All payloads and error bodies follow
`contracts/openapi/openapi.yaml`; event payloads follow `contracts/asyncapi/`.

## Gateway and portal

| Component | Provided interfaces (balls) | Required interfaces (sockets) |
|---|---|---|
| **Nginx gateway** | `GET /healthz`; reverse proxy for `/api/auth/*`, `/api/applications/*`, `/api/documents/*`, `/api/fees/*`, `/api/payments/*`, `/api/notifications/*`, `/api/reports/*`, and `/` → portal. Upstream down → shared `502` JSON `{ error: { code: 'SERVICE_UNAVAILABLE', message } }`. | DNS/resolved upstream sockets `auth:3001`, `applications:3002`, `documents:3003`, `payments:3004`, `notifications:3005`, `reports:3006`, `portal:80`; `backend/gateway/nginx.conf` mount. |
| **UniFlow portal** (`front/`, React SPA served by Nginx) | User-facing screens: login, student/registrar dashboards, application form and timeline, document checklist, fees/sandbox checkout, notification centre, reports, global degradation banner. | Same-origin `/api` from the gateway, JWT in `localStorage`, integrated `front/src/design-system/` UI components, `/healthz` from its own Nginx. |

## Deployable services

| Component | Provided interfaces (balls) | Required interfaces (sockets) |
|---|---|---|
| **Auth service** | `POST /api/auth/login` → `{ token, user }` (401 invalid, 429 rate limited); `GET /api/auth/me`; `POST /api/auth/logout` (204, revokes session); `GET /api/auth/registrar/ping`; `GET /healthz`; exports `@uniflow/auth-middleware` (`signToken`, `verifyToken`, `requireAuth`, `requireRole`). | `auth.users` schema via `pg`; `bcryptjs` password hashes; `jsonwebtoken` HS256 signing; `JWT_SECRET`, `JWT_EXPIRES_IN`, `RATE_LIMIT_MAX` from `.env`. |
| **Applications service** | `POST /api/applications` (201 DRAFT), `GET /api/applications/me`, `GET /api/applications?status=`, `GET /api/applications/:id`, `PUT /api/applications/:id`, `POST /api/applications/:id/submit`, `POST /api/applications/:id/start-review`, `POST /api/applications/:id/review`, `GET /healthz`; publishes `application.reviewed`; consumes `payment.completed` for guarded `AWAITING_PAYMENT → REGISTERED`. | `@uniflow/auth-middleware`; pure `stateMachine.ts`; `applications` schema; Redis subscribe to `payment.completed`; **internal** `POST /internal/fees` on Payments with `X-Internal-API-Key` on approval; `PAYMENTS_URL`, fee amount/description. |
| **Documents service** | `POST /api/documents` (multipart, 201 metadata), `GET /api/documents` (list), `GET /api/documents/:id` (stream), `DELETE /api/documents/:id`, `GET /healthz`. | `@uniflow/auth-middleware`; `applications.documents` rows; S3 API on MinIO; MIME/extension/magic-byte validator; 5 MB limit; SHA-256 content-hash keys for duplicate detection. |
| **Payments service** | `POST /api/fees` (registrar), `GET /api/fees/me`, `POST /api/payments/checkout` → `{ reference, checkoutUrl }`, `POST /api/payments/callback` (signature + server-side amount + idempotent), **internal** `POST /internal/fees` (approval hook, `X-Internal-API-Key`), `GET /healthz`; publishes `payment.completed`. | `PaymentProvider` interface (`MockProvider` default, `ChapaProvider` stub), `payments` schema, Redis publish, `PAYMENT_SIGNING_SECRET`, `INTERNAL_API_KEY`, `PAYMENT_CALLBACK_URL` from `.env`. |
| **Notifications service** (standalone `notification/`) | `GET /api/notifications` (own, newest first), `PATCH /api/notifications/:id` (own only), `GET /healthz`; optional email send on `payment.completed`. | Standalone HS256 JWT check (`notification/src/middleware/auth.ts`); Redis subscribe to `payment.completed` and `application.reviewed`; AsyncAPI/zod validation; `notifications` schema with unique `event_id`; SMTP via MailHog; `NOTIFICATION_EMAILS` map and domain from `.env`. |
| **Report service** | `GET /api/reports/applications?status=&department=&from=&to=&format=pdf\|xlsx` → PDF or XLSX (403 for non-registrar, valid empty export), `GET /healthz`. | `@uniflow/auth-middleware`; read-only `report_reader` grants on `applications` + `payments`; `pdfkit` for PDF; `exceljs` for XLSX. |

## Shared packages and reused infrastructure

| Component | Provided interfaces (balls) | Required interfaces (sockets) |
|---|---|---|
| **Frontend UI module (`front/src/design-system/`)** | Typed React components `Button`, `Input`, `Table`, `Card`, `Modal`, `StatusBadge`, `Timeline` integrated inside `front/`. | React 18 and Tailwind CSS 4 utility classes scanned inside `front/src/`. |
| **`@uniflow/auth-middleware`** | `signToken`, `verifyToken`, `requireAuth`, `requireRole('registrar')`, shared `AuthenticatedUser` type. | `jsonwebtoken`, the same `JWT_SECRET` as Auth, Express request typing. |
| **PostgreSQL** | Four service schemas (`auth`, `applications`, `payments`, `notifications`) plus the `report_reader` NOLOGIN role and read grant. | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, init/seed mount, healthcheck. |
| **Redis** | Pub/Sub channels `payment.completed` and `application.reviewed`. | `REDIS_URL` from `.env` and Docker DNS name `redis`. |
| **MinIO** | S3 `PutObject`/`GetObject`/`DeleteObject` on bucket `documents`; console on `:9001`; `mc ready` healthcheck. | `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `minio-seed` one-shot uploader. |
| **MailHog** | SMTP on `:1025` and web inbox on `:8025`. | `SMTP_HOST`/`SMTP_PORT`/`SMTP_FROM` from `.env`. |

## Shared error contract

All HTTP failures use the same shape from `contracts/openapi/openapi.yaml`:

```json
{ "error": { "code": "SERVICE_UNAVAILABLE", "message": "…", "details": {} } }
```

Common codes: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
`CONFLICT`, `ILLEGAL_TRANSITION`, `INVALID_PAYMENT`, `DUPLICATE_DOCUMENT`,
`FEE_CREATION_FAILED`, `SERVICE_UNAVAILABLE`, `RATE_LIMITED`. `details` is
optional and carries zod field errors where applicable. Portal tests assert
`data-variant`, `data-status` and `data-read` attributes, never CSS classes.



