# @uniflow/applications

Student application lifecycle: create and edit drafts, submit them for
registrar review, and list the registrar queue. The service is the only writer
of application status and delegates every transition decision to a pure state
machine.

## Endpoints

All routes are served under `/api/applications` behind the gateway.

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/applications` | student | `201` created in `DRAFT`; `400` validation |
| `GET` | `/api/applications/me` | student | `200` own applications only |
| `GET` | `/api/applications` | registrar | `200` all applications; `?status=` / `?department=` filters |
| `GET` | `/api/applications/:id` | owner or registrar | `200`; `403` another student; `404` unknown |
| `PUT` | `/api/applications/:id` | owner (student) | `200`; `400 ILLEGAL_TRANSITION` unless `DRAFT`/`RETURNED` |
| `POST` | `/api/applications/:id/submit` | owner (student) | `200` now `SUBMITTED`; `400` from any other status |
| `POST` | `/api/applications/:id/start-review` | registrar | `200` now `UNDER_REVIEW`; `400` unless `SUBMITTED` |
| `POST` | `/api/applications/:id/review` | registrar | `200` decision applied (`approve`/`reject`/`return`); approve creates the fee and ends in `AWAITING_PAYMENT`; `400` for illegal transitions; reject/return require a comment |
| `GET` | `/healthz` | none | `200 { service: "applications", status: "ok" }` |

Errors use the shared contract: `{ error: { code, message, details? } }`.

## State machine

`src/stateMachine.ts` is pure: no database, network, clock or environment
access. `canTransition(from, event, role)` is the single authority for the
design.md §2.2 table; every pair outside it returns
`{ allowed: false, reason }`.

| From | Event | Role | To |
|---|---|---|---|
| `DRAFT` | `submit` | student | `SUBMITTED` |
| `RETURNED` | `submit` | student | `SUBMITTED` |
| `SUBMITTED` | `startReview` | registrar | `UNDER_REVIEW` |
| `UNDER_REVIEW` | `reject` | registrar | `REJECTED` |
| `UNDER_REVIEW` | `return` | registrar | `RETURNED` |
| `UNDER_REVIEW` | `approve` | registrar | `APPROVED` |
| `APPROVED` | `feeCreated` | system | `AWAITING_PAYMENT` |
| `AWAITING_PAYMENT` | `paymentCompleted` | system | `REGISTERED` |

`canEdit(status)` is `true` only for `DRAFT` and `RETURNED`, which is the update
eligibility rule (Requirements 2.2, 2.3). The later review, fee and payment
tasks reuse `transitionAsSystem` for the role-agnostic rows; no HTTP route can
invoke a `system` event.

## Behaviour notes

- The student is always taken from the verified JWT; `student_id` is never read
  from the request body, so callers cannot create or read another student's
  applications (Requirement 2.5, Property 6).
- Rejected updates and submissions return `400` with
  `code: "ILLEGAL_TRANSITION"` and leave the stored status untouched
  (Property 2). `updated_at` only changes when an update is accepted.
- `personal_data` is validated with zod: `first_name` and `last_name` are
  required, `phone` and `address` are optional, and strings are trimmed.
- `submitted_at` is set from an injectable clock on the first submission; a
  returned application keeps its original timestamp when resubmitted.
- The review workflow (Task 7): `startReview` moves `SUBMITTED -> UNDER_REVIEW`
  (registrar only), and `review` with `decision` `approve | reject | return`
  moves `UNDER_REVIEW -> APPROVED | REJECTED | RETURNED`. Every decision goes
  through `canTransition`, so illegal moves return `400 ILLEGAL_TRANSITION`
  and leave the status unchanged. `reject` and `return` require a comment and
  store it in `review_comment`; `approve` may carry an optional comment.
- A successful review publishes the `application.reviewed` event on the
  Redis channel `application.reviewed` (payload per
  `contracts/asyncapi/application.reviewed.yaml`). The payload is built
  without I/O so tests can assert it; publishing happens through the
  injectable `EventPublisher` (the real service uses the Redis publisher).
- Approval hook (Task 10): before recording an approval, the service calls the
  Payment service's `POST /internal/fees` with `X-Internal-API-Key` (the
  `IFeeCreateAPI` interface, idempotent on `application_id`). If that call
  fails the application stays `UNDER_REVIEW`, nothing is published, and the
  endpoint returns `502 FEE_CREATION_FAILED` so the registrar can retry. After
  the fee exists the service records `APPROVED`, publishes
  `application.reviewed`, and completes the system transition
  `APPROVED -> AWAITING_PAYMENT` via `feeCreated`.
- Registration consumer (Task 10): `src/services/registrationConsumer.ts`
  subscribes to `payment.completed` on Redis. It validates the payload against
  `contracts/asyncapi/payment.completed.yaml`; malformed messages are logged
  and discarded. A valid event is applied with the `system`
  `paymentCompleted` event, so only `AWAITING_PAYMENT -> REGISTERED` succeeds.
  Any other status (including a redelivered `REGISTERED` event) is logged as a
  mismatch, leaves the row untouched, and never crashes the service.
- The in-memory repository in `tests/helpers/` lets the API tests run without
  PostgreSQL, mirroring the Auth service pattern.

## Environment

| Variable | Default (dev) | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `JWT_SECRET` | required in production | HS256 verification key (must match Auth) |
| `PORT` | `3002` | internal listen port |
| `REDIS_URL` | `redis://localhost:6379` | Redis for the `application.reviewed` event and the `payment.completed` consumer |
| `PAYMENTS_URL` | `http://localhost:3004` | Payment service base URL for the approval hook |
| `INTERNAL_API_KEY` | dev-only value; required in production | shared secret for `POST /internal/fees` |
| `REGISTRATION_FEE_AMOUNT` | `1500` | fee created on approval (max two decimals) |
| `REGISTRATION_FEE_DESCRIPTION` | `Registration fee` | fee description shown to the student |

## Local demo

```bash
docker compose up -d postgres auth applications gateway
```

Use the seeded accounts (password `password123`):

```bash
# Log in and capture the student token
curl -s -X POST localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"student1@example.com","password":"password123"}'

# Create a draft
curl -s -X POST localhost:8080/api/applications \
  -H "Authorization: Bearer <student-token>" \
  -H 'Content-Type: application/json' \
  -d '{"department":"Software Engineering","semester":"2026-Fall","personal_data":{"first_name":"Abebe","last_name":"Bikila"}}'

# Submit it (DRAFT -> SUBMITTED)
curl -s -X POST localhost:8080/api/applications/<id>/submit \
  -H "Authorization: Bearer <student-token>"

# A later edit is rejected with 400 and does not change the status
curl -s -X PUT localhost:8080/api/applications/<id> \
  -H "Authorization: Bearer <student-token>" \
  -H 'Content-Type: application/json' \
  -d '{"department":"Computer Science"}'

# Registrar queue (filtered)
curl -s 'localhost:8080/api/applications?status=SUBMITTED' \
  -H "Authorization: Bearer <registrar-token>"
```

Review workflow (Task 7):

```bash
# Registrar pulls the submitted application into review
curl -s -X POST localhost:8080/api/applications/<id>/start-review \
  -H "Authorization: Bearer <registrar-token>"

# Record a return decision with a comment
curl -s -X POST localhost:8080/api/applications/<id>/review \
  -H "Authorization: Bearer <registrar-token>" \
  -H 'Content-Type: application/json' \
  -d '{"decision":"return","comment":"Please add the ID card"}'

# Approve: creates the fee, records APPROVED -> AWAITING_PAYMENT
curl -s -X POST localhost:8080/api/applications/<id>/review \
  -H "Authorization: Bearer <registrar-token>" \
  -H 'Content-Type: application/json' \
  -d '{"decision":"approve"}'

# The student's pending fee now exists
curl -s localhost:8080/api/fees/me \
  -H "Authorization: Bearer <student-token>"

# After the sandbox payment callback, the consumer flips the application
curl -s localhost:8080/api/applications/<id> \
  -H "Authorization: Bearer <student-token>"
# => "status": "REGISTERED"

# A decision from SUBMITTED (or start-review from another status) is 400
curl -s -o /dev/null -w '%{http_code}\n' -X POST localhost:8080/api/applications/<id>/review \
  -H "Authorization: Bearer <registrar-token>" \
  -H 'Content-Type: application/json' \
  -d '{"decision":"approve"}'
```

If host port `8080` is already taken, publish the gateway elsewhere or test the
service directly on `localhost:3002`.

## Tests

```bash
npm test -w @uniflow/applications
```

- `tests/stateMachine.test.ts` — exact eight-row table, Property 1 (generated
  status × event × role combinations), Property 3 (`canEdit` is exactly
  `DRAFT`/`RETURNED`), and representative illegal moves.
- `tests/applications.api.test.ts` — Supertest: `201` create, `400` validation,
  owner/registrar reads, `403` foreign application, `403` student on the
  registrar list, submit from `DRAFT`/`RETURNED`, Property 2 (illegal
  transitions leave the status unchanged), Property 6 (tenant isolation).
- `tests/review.test.ts` — Supertest for the review workflow: `startReview`
  only from `SUBMITTED`, decisions only from `UNDER_REVIEW`, comment
  required for reject/return, illegal transitions leave the status
  unchanged, approve creates exactly one fee and ends in `AWAITING_PAYMENT`,
  a failed fee call returns `502` and leaves `UNDER_REVIEW`, the
  `application.reviewed` event is published on approve, and Property 2 at the
  API layer for the review actions.
- `tests/registrationConsumer.test.ts` — the guarded registration consumer:
  `AWAITING_PAYMENT -> REGISTERED`, redelivery is a no-op mismatch, malformed
  and out-of-contract messages are discarded, unknown applications are
  ignored, Property 10 over the full status matrix, and schema sync with
  `contracts/asyncapi/payment.completed.yaml`.
- `tests/health.test.ts` — `/healthz`.

