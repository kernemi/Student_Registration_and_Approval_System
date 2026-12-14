# P7: Student Registration and Approval System

SWEG5107 Software Component Design group project. Students apply online,
upload documents, a registrar reviews and approves/rejects/returns, approved
students pay a (sandbox/mock) registration fee, and payment completes
registration with a notification.

## Structure

- `apps/portal` — React 18 + Vite + React Router + **Tailwind CSS 4** student/registrar portal
- `services/` — auth, applications, documents, payments, notifications, reports (Express + TypeScript)
- `packages/design-system` — shared React UI components (Tailwind utility classes)
- `packages/auth-middleware` — shared `@p7/auth-middleware` (token verification)
- `contracts/` — OpenAPI (REST) and AsyncAPI (events) source of truth
- `database/` — PostgreSQL schema init and seed
- `gateway/` — Nginx reverse proxy config
- `docs/` — diagrams and tool plan
- `tests/integration/` — cross-service integration tests

## Development

```bash
npm install
npm run lint
npm test
npm run build
```

Every deployable exposes `/healthz`. Infra (Postgres, Redis, MinIO, MailHog) is
wired via `docker-compose.yml`. The Auth, Applications and Documents services
run against the seeded database and object store; the remaining services are
enabled as their tasks land.

```bash
docker compose up -d postgres minio auth applications documents gateway
```

The `minio-seed` one-shot container uploads placeholder objects for the
document rows in `database/seed.sql`, so seeded applications download cleanly.
See `services/auth/README.md`, `services/applications/README.md` and
`services/documents/README.md` for endpoint tables, demo curls and behaviour
notes.

## Registration event flow

Approval and registration are joined by events rather than shared database
writes:

1. A registrar approves an application. The Applications service calls the
   Payments service's internal `POST /internal/fees` (shared
   `INTERNAL_API_KEY`, one fee per `application_id`) and records
   `APPROVED -> AWAITING_PAYMENT`.
2. The student pays the pending fee in the sandbox. The Payments service
   verifies the callback and publishes `payment.completed` on Redis.
3. The Applications registration consumer validates the event and moves
   `AWAITING_PAYMENT -> REGISTERED`. Any other current status is logged as a
   mismatch and left unchanged.
4. The Notifications consumer stores exactly one in-app notification and sends
   one MailHog email for the same event.

```bash
docker compose up -d --build
# portal on :5173, gateway on :8080, MailHog UI on :8025
```

The seeded data already contains an approved application, an
`AWAITING_PAYMENT` application and pending fees, so the full flow can be shown
without creating new records. `services/applications/README.md` and
`services/payments/README.md` list the individual demo curls.

## Frontend styling

The portal owns the single Tailwind entry point at
`apps/portal/src/styles.css` (`@import 'tailwindcss'`). Tailwind CSS 4 is wired
through the official `@tailwindcss/vite` plugin. Because
`@p7/design-system` lives outside the Vite project root, the stylesheet uses
`@source '../../../packages/design-system/src'` so the utility classes used by
the shared components are included in the portal bundle.

There is no hand-written component CSS: every shared component and page uses
Tailwind utility classes, and the design system therefore has no stylesheet of
its own to import. See `apps/portal/README.md` and
`packages/design-system/README.md` for details.

## Demo accounts

After `docker compose up -d postgres auth applications` (or the seeded
database), the portal accepts the synthetic accounts below. The password for
all of them is `password123`.

| Email | Role |
|---|---|
| `student1@example.com` | student |
| `student2@example.com` | student |
| `registrar@example.com` | registrar |

## 15-minute demo script

Use only the synthetic seeded accounts above (password `password123`). Start the
stack with `docker compose up -d --build`, run the portal with
`npm run dev -w @p7/portal`, and open `http://localhost:5173`. If the gateway is
published on another port, set `VITE_PROXY_TARGET` (for example
`http://localhost:8088`) before starting Vite.

1. **Intro — 2 min.** Walk through the happy path: student applies and uploads
   documents, registrar reviews, approval creates a fee, payment completes
   registration and emits a notification, registrar exports a report. Stress
   that all data is synthetic and the checkout is a sandbox (no real money).
2. **Architecture — 3 min.** Show the browser → portal → gateway → six services
   flow in `docs/diagrams/`, the OpenAPI/AsyncAPI sources in `contracts/`, the
   state machine in `services/applications/src/stateMachine.ts`, and the event
   join in `services/applications/src/services/registrationConsumer.ts`.
3. **Live demo — 7 min.**
   1. Sign in as `registrar@example.com`. The dashboard shows status counts and
      a SUBMITTED queue; filter by status and open an applicant to see documents
      and review history. Start a review and approve: the Applications service
      calls the Payments internal fee hook, so a new pending fee appears for the
      student and the application becomes `AWAITING_PAYMENT`.
   2. From the dashboard's **Open reports** link, filter by status/department,
      download a PDF, switch to XLSX and download again.
   3. Sign in as `student1@example.com`. The student overview shows the stage,
      document checklist counts, pending fee and unread notifications. Edit the
      RETURNED application, attach a transcript, submit it, then open **My
      fees** and follow checkout to `/checkout/mock`. Click **Pay**; the header
      bell gains the payment notification and the application reaches
      `REGISTERED` after the `payment.completed` event is consumed.
   4. Demonstrate degradation: `docker compose stop notifications`, reload the
      student dashboard and show the global "temporarily unavailable" banner
      while the rest of the page stays mounted and usable. Restart the service
      to clear the banner. An illegal submit shows the 400 message inline; a
      401 clears the session and redirects to `/login`.
4. **Testing and conclusion — 3 min.** Run `npm run lint`,
   `npx vitest run --testTimeout=20000` (use the longer timeout for the bcrypt
   property test) and `npm run build`. Recap the contracts, loose coupling via
   Redis events, tenant isolation and the shared design system.

If repeated demo logins return 429, the auth rate limit is 5 attempts per 15
minutes per IP; restart the auth container (`docker compose restart auth`) to
reset it for the next run.
