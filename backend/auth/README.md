# @uniflow/auth

Login, JWT issuance (`8h`), current-user resolution, logout/session revocation, rate limiting, Admin user management, IT password reset & system health check, and audit logging (`auth.audit_logs`).

## Endpoints

All routes are served under `/api/auth` behind the gateway.

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/auth/login` | none | `200 { token, user: { id, name, role } }`; `401` bad credentials; `403 ACCOUNT_DISABLED`; `429` rate limited |
| `GET` | `/api/auth/me` | Bearer | `200 { id, name, role }`; `401` missing/invalid/expired/revoked |
| `POST` | `/api/auth/logout` | Bearer | `204`, sets `auth.users.revoked_at` |
| `GET` | `/api/auth/registrar/ping` | `registrar` | `200 { ok: true, scope: 'registrar' }` |
| `GET` | `/api/auth/admin/users` | `admin` | `200` list of all users (no password hashes) |
| `POST` | `/api/auth/admin/users` | `admin` | `201` create user account (audit logged) |
| `PATCH` | `/api/auth/admin/users/:id/role` | `admin` | `200` change user role (self-demotion blocked; audit logged) |
| `PATCH` | `/api/auth/admin/users/:id/status` | `admin` | `200` deactivate/reactivate user & revoke sessions (self-deactivation blocked; audit logged) |
| `GET` | `/api/auth/admin/audit-logs` | `admin` or `it` | `200` recent audit entries (`?limit=100`) |
| `POST` | `/api/auth/audit` | `admin` or `it` | `201` record cross-service audit event |
| `GET` | `/api/auth/it/users` | `it` | `200` list users for IT password reset |
| `PATCH` | `/api/auth/it/users/:id/password` | `it` | `200` reset password, revoke active sessions, audit log |
| `GET` | `/api/auth/it/health` | `it` | `200` role counts + `/healthz` latency check for sibling microservices |
| `GET` | `/healthz` | none | `200 { service: "auth", status: "ok" }` |

Errors use the shared contract: `{ error: { code, message, details? } }`.

## Environment

| Variable | Default (dev) | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | required in production | HS256 signing key |
| `JWT_EXPIRES_IN` | `8h` | Token lifetime |
| `RATE_LIMIT_MAX` | `5` | Login attempts per 15-minute window |
| `CORS_ORIGIN` | `*` in Docker / Vercel URL in prod | Allowed browser origins (comma-separated) |
| `APPLICATIONS_URL`, `DOCUMENTS_URL`, `PAYMENTS_URL`, `NOTIFICATIONS_URL`, `REPORTS_URL` | empty (`unconfigured`) | Used by `GET /api/auth/it/health` |
| `PORT` | `3001` | Internal listen port |

## Tests

From `student-registration/`:
```bash
npm test -w @uniflow/auth
npm test -w @uniflow/auth-middleware
```

- `backend/auth/tests/auth.api.test.ts` — Supertest API tests
- `backend/auth/tests/properties.test.ts` — fast-check JWT & bcrypt property tests
- `backend/auth-middleware/tests/` — token & role middleware tests
