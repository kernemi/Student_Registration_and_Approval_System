# P7: Student Registration and Approval System

SWEG5107 Software Component Design group project. Students apply online,
upload documents, a registrar reviews and approves/rejects/returns, approved
students pay a (sandbox/mock) registration fee, and payment completes
registration with a notification.

## Structure

- `apps/portal` — React (Vite, TypeScript) student/registrar portal
- `services/` — auth, applications, documents, payments, notifications, reports (Express + TypeScript)
- `packages/design-system` — shared React UI components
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

Services expose `/healthz`. Infra (Postgres, Redis, MinIO, MailHog) is wired
via `docker-compose.yml` (populated in later tasks).
