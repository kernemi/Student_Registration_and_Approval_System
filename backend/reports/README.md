# @uniflow/reports

Read-only PDF and Excel (XLSX) reporting over applications and payments for **registrars** and **admins**.

## Endpoints

| Method | Path | Auth | Result |
|---|---|---|---|
| `GET` | `/api/reports/applications` | `registrar` or `admin` | `200` PDF/XLSX download (`X-Report-Row-Count`); `400` invalid filters; `403` other roles |
| `GET` | `/healthz` | none | `200 { service: "reports", status: "ok" }` |

Query filters: `status`, `department`, `from`, `to` (`YYYY-MM-DD`), `format` (`pdf` default or `xlsx`). Empty matches return a valid empty PDF/XLSX file.

## Data Access

Documented cross-schema read exception: runs `SET ROLE report_reader` inside a `READ ONLY` transaction to query `applications.applications`, `payments.fees`, and `payments.payments` (`backend/db/init.sql`).

## Environment

| Variable | Default (dev) | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | required in production | HS256 verification key |
| `REPORT_DB_ROLE` | `report_reader` | Read-only role assumed per query |
| `CORS_ORIGIN` | `*` in Docker | Allowed browser origins |
| `PORT` | `3006` | Internal listen port |

## Tests

From `student-registration/`:
```bash
npm test -w @uniflow/reports
```
