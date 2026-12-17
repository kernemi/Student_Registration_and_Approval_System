# UniFlow : Student Registration and Approval System

SWEG5107 Software Component Design group project. Students apply online,
upload documents, a registrar reviews/approves/rejects/returns, approved
students pay a sandbox registration fee, and the verified `payment.completed`
event completes registration and creates a notification.

**All data is synthetic. No real money is processed.**

## 1. Prerequisites

| Requirement | Needed for | Notes |
|---|---|---|
| Docker Engine 24+ with Compose v2 (`docker compose`) | Full demo, integration tests | Docker Desktop on Windows/macOS; the daemon must be running. |
| Git | Fresh clone | Repo URL below. |
| Node.js 20+ and npm 10+ | `lint`, `test`, `build` on the host | Not required to run the container demo. |
| Free host ports | Full stack | `8080` (gateway), `5173` (portal static), `8025` (MailHog UI), `9000/9001` (MinIO), `5432` (Postgres), `6379` (Redis), `3001–3006` (service debugging). |

Check the tools with `docker --version`, `docker compose version`, `node -v`
and `npm -v`.

## 2. Fresh-clone setup

```bash
git clone https://github.com/kernemi/-Student_Registration_and_Approval_System.git
cd student-registration
cp .env.example .env          # edit secrets/ports if needed; never commit .env
docker compose up -d --build --wait
```

Open **<http://localhost:8080>**. The gateway serves the built React portal at
`/` and proxies every `/api/*` call to the relevant service. The portal
container's default `VITE_API_BASE_URL` is empty, which means same-origin `/api`
— use the gateway origin, not the direct `:5173` port, for the full demo. To use
the direct portal port instead, set `VITE_API_BASE_URL=http://localhost:8080` in
`.env` before `up --build`.

Other local endpoints:

| URL | What it is |
|---|---|
| <http://localhost:8080/healthz> | Gateway self-check |
| <http://localhost:8025> | MailHog inbox (payment email) |
| <http://localhost:9001> | MinIO console (`minioadmin` / `minioadmin` by default) |
| `http://localhost:3001–3006/healthz` | Direct service health checks (debug only) |

Stop and remove data with `docker compose down -v`. Omit `-v` to keep the
Postgres/object-store volumes between runs.

### Environment

`.env.example` documents every variable. The important groups are:

| Group | Variables | Purpose |
|---|---|---|
| Database | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Seed URL interpolation for every service. |
| Security | `JWT_SECRET`, `JWT_EXPIRES_IN`, `RATE_LIMIT_MAX`, `INTERNAL_API_KEY`, `PAYMENT_SIGNING_SECRET` | JWT signing, demo login guard (5/15 min), internal approval hook, callback HMAC. Demo defaults are explicitly `dev-only-insecure-*`; change them outside the lab. |
| Payment | `PAYMENT_PROVIDER`, `CHAPA_SECRET`, `PAYMENT_CALLBACK_URL`, `REGISTRATION_FEE_AMOUNT`, `REGISTRATION_FEE_DESCRIPTION` | Mock by default; Chapa stub selected by env only. |
| Storage / mail | `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BUCKET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `NOTIFICATION_EMAILS` | Document objects and the MailHog demo. |
| Ports | `GATEWAY_PORT`, `PORTAL_PORT`, `AUTH_PORT`, `APPLICATIONS_PORT`, `DOCUMENTS_PORT`, `PAYMENTS_PORT`, `NOTIFICATIONS_PORT`, `REPORTS_PORT` | Published host ports. |
| Portal build | `VITE_API_BASE_URL`, `VITE_PROXY_TARGET` | Empty = same-origin through the gateway; the second value only affects the local Vite dev proxy. |

If host port `8080` is occupied by another project, set `GATEWAY_PORT=8088` in
`.env` and open `http://localhost:8088`.

## 3. Seeded accounts

The database init mounts `db/init.sql`, `db/seed.sql` and the MinIO seed
one-shot container, so a fresh stack already has two students, one registrar,
nine applications, documents, pending fees and notifications.

| Email | Role |
|---|---|
| `student1@example.com` | student |
| `student2@example.com` | student |
| `registrar@example.com` | registrar |

Password for all three: **`password123`**.

## 4. Fifteen-minute demo script

1. **Intro — 2 min.** Walk through the happy path: student applies and uploads
   documents → registrar reviews → approval creates a fee → sandbox payment
   publishes `payment.completed` → status becomes `REGISTERED` and one
   notification/email arrives → registrar exports a report. Stress that all
   data is synthetic and no real money moves.
2. **Architecture — 3 min.** Show
   [`docs/diagrams/component-diagram.md`](docs/diagrams/component-diagram.md),
   the state machine in
   [`docs/diagrams/state-machine.md`](docs/diagrams/state-machine.md), the
   OpenAPI/AsyncAPI sources in `contracts/`, and the event join in
   `backend/applications/src/services/registrationConsumer.ts`.
3. **Live demo — 7 min.**
   1. Sign in as `registrar@example.com`. The dashboard shows status counts and
      a SUBMITTED queue; filter by status, open an applicant, see documents and
      review history. Start a review and approve: the Applications service
      calls the Payments internal fee hook, a pending fee appears for the
      student, and the status becomes `AWAITING_PAYMENT`.
   2. From **Open reports**, filter by status/department, download a PDF,
      switch to XLSX and download again.
   3. Sign in as `student1@example.com`. Edit the RETURNED application, attach
      a transcript, submit, open **My fees**, follow checkout to
      `/checkout/mock` and click **Pay**. The bell gains one payment
      notification, the MailHog inbox shows the email, and the application
      reaches `REGISTERED` after the `payment.completed` event is consumed.
   4. Show degradation: `docker compose stop notifications`, reload the
      student dashboard and point at the global "temporarily unavailable"
      banner while the rest of the page stays mounted. Restart with
      `docker compose start notifications` to clear it. An illegal submit shows
      the shared-contract `400` inline; a `401` clears the session and
      redirects to `/login`.
4. **Testing and conclusion — 3 min.** Show the CI jobs and recap contracts,
   Redis loose coupling, tenant isolation and the shared design system.

If repeated logins return `429`, the demo guard is 5 attempts per 15 minutes per
IP; `docker compose restart auth` resets it for the next run.

## 5. Registration event flow

1. A registrar approves. Applications calls Payments `POST /internal/fees`
   (shared `INTERNAL_API_KEY`, unique `application_id`), records `APPROVED` and
   dispatches the system event `feeCreated → AWAITING_PAYMENT`.
2. The student pays. Payments verifies the callback signature and the
   server-side amount, marks the fee paid and publishes `payment.completed` on
   Redis (AsyncAPI payload validated on the publisher side).
3. The Applications consumer validates the event and transitions
   `AWAITING_PAYMENT → REGISTERED`; any other status is logged as a mismatch.
4. The Notifications consumer stores exactly one in-app row (unique `event_id`)
   and sends one MailHog email. Replays are no-ops.

## 6. Tests and CI

From the repository root, with dependencies installed once via `npm ci`:

```bash
npm run lint                            # ESLint over all workspaces
npx vitest run --testTimeout=20000      # unit, property, API, portal and contract tests
npm run build                           # tsc / Vite builds for every workspace
npm run verify:compose                  # compose config + 12 required services
```

The longer Vitest timeout is needed for the bcrypt property test on slower
machines. Integration tests need the live stack:

```bash
docker compose up -d --build --wait
npm run test:integration                # payment → REGISTERED + one notification,
                                        # approval → fee, upload → stream, review
                                        # → notification, service up check
bash scripts/integration.sh             # also stops notifications and asserts 502
docker compose down -v
```

`.github/workflows/ci.yml` runs three jobs on every push/PR: a per-workspace
`verify` matrix (lint/test/build), a PostgreSQL `database` schema+seed smoke
test, and the `integration` job that executes `scripts/integration.sh` on a
Docker-capable runner with `RATE_LIMIT_MAX=100`.

## 7. Repository map and documentation

- `front/` — React 18 + Vite + React Router + Tailwind CSS 4 portal, with shared UI components integrated under `front/src/design-system/`
- `db/` — PostgreSQL schema (`init.sql`), synthetic seed (`seed.sql`), and SQL smoke tests
- `backend/` — Core Express + TypeScript microservices (`auth`, `applications`, `documents`, `payments`, `reports`), shared `auth-middleware`, and `gateway/nginx.conf`
- `notification/` — **Standalone** notification microservice (own `package.json`, `Dockerfile`, JWT middleware, Redis subscriber, and tests)
- `contracts/` — OpenAPI 3.1 REST and AsyncAPI event contracts
- `tests/contract/`, `tests/integration/` — contract and compose-stack evidence
- `docs/` — [`documentation index`](docs/README.md): tool plan, Mermaid
  component/state/deployment diagrams, interface tables and reuse evaluation

The frontend owns the single Tailwind entry point (`front/src/styles.css`). See
`front/README.md`, `notification/README.md`, and each `backend/*/README.md` for
endpoint tables, environment variables and focused demo commands.


