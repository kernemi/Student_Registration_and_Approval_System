# @uniflow/applications

Student application lifecycle: create and edit drafts, submit/resubmit for registrar review, run the registrar review queue, provide admin read-only monitoring, and manage DB-backed registration settings (`applications.settings`). Only this service writes application status, via the pure `src/stateMachine.ts`.

## Endpoints

All routes are served under `/api/applications` behind the gateway and require a Bearer token.

| Method | Path | Auth | Result |
|---|---|---|---|
| `GET` | `/api/applications/settings` | any authenticated | `200` registration fee amount, active semester, departments |
| `PUT` | `/api/applications/admin/settings` | `admin` | `200` update DB-backed fee, semester, departments |
| `POST` | `/api/applications` | `student` | `201` created in `DRAFT` |
| `GET` | `/api/applications/me` | `student` | `200` own applications only |
| `GET` | `/api/applications` | `registrar` or `admin` | `200` all applications; `?status=` / `?department=` filters |
| `GET` | `/api/applications/:id` | owner, `registrar`, or `admin` | `200`; `403` another student; `404` unknown |
| `PUT` | `/api/applications/:id` | owner (`student`) | `200`; `400 ILLEGAL_TRANSITION` unless `DRAFT`/`RETURNED` |
| `POST` | `/api/applications/:id/submit` | owner (`student`) | `200` now `SUBMITTED`; publishes `application.submitted` |
| `POST` | `/api/applications/:id/start-review` | `registrar` | `200` now `UNDER_REVIEW` |
| `POST` | `/api/applications/:id/review` | `registrar` | `200` (`approve`/`reject`/`return`); approve creates fee via internal hook and ends in `AWAITING_PAYMENT`; publishes `application.reviewed` |
| `GET` | `/healthz` | none | `200 { service: "applications", status: "ok" }` |

## State Machine (`src/stateMachine.ts`)

| From | Event | Role | To |
|---|---|---|---|
| `DRAFT` / `RETURNED` | `submit` | `student` | `SUBMITTED` |
| `SUBMITTED` | `startReview` | `registrar` | `UNDER_REVIEW` |
| `UNDER_REVIEW` | `reject` / `return` / `approve` | `registrar` | `REJECTED` / `RETURNED` / `APPROVED` |
| `APPROVED` | `feeCreated` | `system` | `AWAITING_PAYMENT` |
| `AWAITING_PAYMENT` | `paymentCompleted` | `system` | `REGISTERED` |

## Events

- **Publishes:** `application.submitted` (on student submit/resubmit), `application.reviewed` (on registrar decision)
- **Consumes:** `payment.completed` (applies guarded `AWAITING_PAYMENT -> REGISTERED`)

## Environment

| Variable | Default (dev) | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | required in production | HS256 verification key |
| `REDIS_URL` | `redis://localhost:6379` | Event pub/sub |
| `PAYMENTS_URL` | `http://localhost:3004` | Internal approval fee hook |
| `INTERNAL_API_KEY` | required in production | Shared secret for `POST /internal/fees` |
| `REGISTRATION_FEE_AMOUNT` | `1500` | Fallback fee if settings row missing |
| `REGISTRATION_FEE_DESCRIPTION` | `Registration fee` | Fee description |
| `CORS_ORIGIN` | `*` in Docker | Allowed browser origins |
| `PORT` | `3002` | Internal listen port |

## Tests

From `student-registration/`:
```bash
npm test -w @uniflow/applications
```
