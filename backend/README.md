# Backend Services (`backend/`)

Core backend domain services, shared JWT middleware, and Nginx API gateway
for UniFlow. All persistence uses local Docker PostgreSQL (`db/`) and local
MinIO object storage.

## Components

| Folder | Package / Role | Port |
|---|---|---|
| `auth/` | `@uniflow/auth` — login, `/me`, logout revocation, rate limiting | `3001` |
| `applications/` | `@uniflow/applications` — pure state machine, CRUD, submit, review, `payment.completed` consumer | `3002` |
| `documents/` | `@uniflow/documents` — file validation (MIME + magic bytes + 5 MB), MinIO storage, streaming | `3003` |
| `payments/` | `@uniflow/payments` — fees, `MockProvider`/`ChapaProvider` adapter, signed idempotent callbacks, `payment.completed` publisher | `3004` |
| `reports/` | `@uniflow/reports` — registrar-only filtered queries (`report_reader`), PDF & XLSX export | `3006` |
| `notification/` | Standalone notification microservice — own `package.json`, `Dockerfile`, JWT/CORS/SSL middleware, Redis subscriber, Brevo/MailHog SMTP | `3005` |
| `auth-middleware/` | `@uniflow/auth-middleware` — shared `signToken`, `verifyToken`, `requireAuth`, `requireRole` | — |
| `gateway/` | `nginx.conf` — mediated reverse proxy (`:8080`) with JSON `502` degradation fallback | `8080` |

## Run Tests & Build for `backend/` Only

From the repository root (`student-registration/`):
```bash
npm run test:backend
npm run build:backend
```
