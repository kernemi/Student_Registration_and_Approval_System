# Database (`backend/db/`)

PostgreSQL 16 schemas and synthetic seed data for UniFlow. One schema per service (`auth`, `applications`, `payments`, `notifications`), with the read-only `report_reader` role exception for `reports`.

## Files

| File | Purpose |
|---|---|
| `init.sql` | Extensions (`pgcrypto`, `citext`), schemas, tables (`auth.users`, `auth.audit_logs`, `applications.applications`, `applications.documents`, `applications.settings`, `payments.fees`, `payments.payments`, `notifications.notifications`), constraints, indexes, and `report_reader` role + `GRANT report_reader TO current_user` |
| `seed.sql` | 8 synthetic demo accounts, 11 applications across all 8 statuses, documents, fees, a verified payment, and notifications |
| `tests/smoke-test.sql` | Verifies row counts, bcrypt hashes, read-only grants, and constraint rejections |

## Demo Accounts (`seed.sql`)

All seeded accounts share the password **`password123`** (synthetic data only).

| Name | Email | Role |
|---|---|---|
| Abebe Bikila | `student1@example.com` | `student` |
| Sara Tesfaye | `student2@example.com` | `student` |
| Kernemi Kidane | `student3@example.com` | `student` |
| Lidiya Abebe | `student4@example.com` | `student` |
| Registrar Ruth | `registrar@example.com` | `registrar` |
| Registrar Daniel | `registrar2@example.com` | `registrar` |
| System Admin | `admin@example.com` | `admin` |
| IT Support | `it@example.com` | `it` |

## Running the Smoke Test

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/init.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/tests/smoke-test.sql
```

## Resetting Local Docker DB

```bash
docker compose --env-file backend/.env down -v
docker compose --env-file backend/.env up -d --build
```
