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
