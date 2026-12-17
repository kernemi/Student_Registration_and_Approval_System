# @uniflow/reports

Registrar-only read reports over applications and payments (Requirements 8.1-8.5).

## Endpoints

| Method | Path | Auth | Result |
|---|---|---|---|
| `GET` | `/api/reports/applications` | registrar | `200` PDF/XLSX download; `400` invalid filters; `403` non-registrar |
| `GET` | `/healthz` | none | `200 { service: "reports", status: "ok" }` |

### Query filters

- `status` — one of the application statuses
- `department` — exact department match
- `from` / `to` — inclusive `YYYY-MM-DD` bounds on the application submission date
- `format` — `pdf` (default) or `xlsx`

An empty result returns a valid empty PDF/XLSX payload (not an error). The
response includes `X-Report-Row-Count`.

## Data access

This service is the documented cross-schema read exception: it queries
`applications.applications`, `payments.fees`, and `payments.payments` as the
read-only `report_reader` role inside a `READ ONLY` transaction (see
`database/init.sql`).

## Environment

| Variable | Default (dev) | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `JWT_SECRET` | required in production | HS256 verification key |
| `PORT` | `3006` | internal listen port |
| `REPORT_DB_ROLE` | `report_reader` | read-only role assumed per report query |

## Local demo

```bash
docker compose up -d --build postgres auth applications payments reports gateway

# Registrar token
curl -s -X POST localhost:8080/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"registrar@example.com","password":"password123"}'

# PDF report (filtered)
curl -s -H "Authorization: Bearer <registrar-token>" \
  "http://localhost:8080/api/reports/applications?status=REJECTED&format=pdf" -o report.pdf

# XLSX report
curl -s -H "Authorization: Bearer <registrar-token>" \
  "http://localhost:8080/api/reports/applications?format=xlsx" -o report.xlsx

# Student gets 403
curl -s -o /dev/null -w '%{http_code}\n' \
  -H "Authorization: Bearer <student-token>" \
  "http://localhost:8080/api/reports/applications?format=pdf"
```

## Tests

```bash
npm test -w @uniflow/reports
```

