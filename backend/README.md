# Backend Services (`backend/`)

Core backend domain services, shared JWT middleware, and Nginx API gateway for UniFlow. Supports both **local Docker Compose** (PostgreSQL, Redis, MinIO, MailHog, Mock payments) and **cloud production** (Neon, Upstash Redis, Supabase Storage, Brevo SMTP, Chapa v2/v1, Render).

## Components

| Folder | Package / Role | Port |
|---|---|---|
| `auth/` | `@uniflow/auth` — login, `/me`, logout revocation, rate limiting, Admin user management, IT password reset & system health check, audit logs (`auth.audit_logs`) | `3001` |
| `applications/` | `@uniflow/applications` — pure state machine, CRUD, submit, review, admin read-only monitoring, DB-backed settings (`applications.settings`), `application.submitted` / `application.reviewed` publisher, `payment.completed` consumer | `3002` |
| `documents/` | `@uniflow/documents` — file validation (MIME + magic bytes + 5 MB + SHA-256 dedup), `DocumentStorage` (`minio` locally / `supabase` in production), owner/registrar/admin read access | `3003` |
| `payments/` | `@uniflow/payments` — fees, `MockProvider` / Chapa v2+v1 `ChapaProvider` adapter, signed idempotent callbacks, receipts, admin payments overview & manual verify, `payment.completed` publisher | `3004` |
| `reports/` | `@uniflow/reports` — registrar & admin filtered queries (`report_reader` read-only role), PDF & XLSX export | `3006` |
| `notification/` | Standalone notification microservice — own `package.json`, `Dockerfile`, JWT/CORS/SSL middleware, Redis subscriber (`payment.completed`, `application.reviewed`, `application.submitted`), admin broadcast (`announcement`), Brevo/MailHog SMTP | `3005` |
| `auth-middleware/` | `@uniflow/auth-middleware` — shared `signToken`, `verifyToken`, `requireAuth`, `requireRole`, `requireAnyRole`, CORS & PG SSL helpers | — |
| `gateway/` | `nginx.conf` (local Docker Compose) & `render.conf.template` (Render) — mediated reverse proxy (`:8080`) with JSON `502` degradation fallback | `8080` |
| `db/` | PostgreSQL 16 schemas (`init.sql`), 8 seeded demo users & 11 applications (`seed.sql`), and constraint smoke test (`tests/smoke-test.sql`) | `5432` |
| `contracts/` | OpenAPI 3.1 (`openapi.yaml`) and AsyncAPI (`asyncapi.yaml` + event schemas) | — |
| `tests/` | Contract tests (`contract/`) and Compose integration tests (`integration/`) | — |

## Run Tests & Build

From `student-registration/`:
```bash
npm run lint
npm run build
npm run test:backend
npm run test:notification
```
