# Database

PostgreSQL schema and synthetic seed data for the UniFlow
system. One schema per service (design.md §4), with a single documented
exception: the Report service gets **read-only** access to the `applications`
and `payments` schemas through the `report_reader` role.

## Files

| File | Purpose |
|---|---|
| `init.sql` | Extensions, schemas, tables, constraints, indexes, `report_reader` grants |
| `seed.sql` | Synthetic users (4 students + 1 registrar), applications across all 8 statuses, documents, fees, a verified payment, and notifications |
| `tests/smoke-test.sql` | Asserts seed row counts, bcrypt hashes, read-only grants, and that every important constraint rejects bad data |

`init.sql` and `seed.sql` run automatically, in that order, the first time the
postgres container starts (they are mounted into
`/docker-entrypoint-initdb.d` by `docker-compose.yml`). `tests/` is **not**
mounted for execution — it is a subdirectory, so Postgres ignores it.

## Demo credentials

All seeded accounts use the password **`password123`**.

| Email | Role |
|---|---|
| `student1@example.com` | student |
| `student2@example.com` | student |
| `student3@example.com` | student |
| `student4@example.com` | student |
| `registrar@example.com` | registrar |

Passwords are hashed at seed time by pgcrypto:
`crypt('password123', gen_salt('bf', 10))` → bcrypt (`$2a$10$…`, cost 10).
Plaintext passwords are never stored.

## Running the smoke test locally

With Docker available, use a disposable Postgres container:

```bash
docker run --rm -d --name uniflow-db-test \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=uniflow -p 5433:5432 postgres:16-alpine

# wait for it to become ready
docker exec uniflow-db-test pg_isready -U postgres

docker exec -i uniflow-db-test psql -U postgres -d uniflow -v ON_ERROR_STOP=1 < db/init.sql
docker exec -i uniflow-db-test psql -U postgres -d uniflow -v ON_ERROR_STOP=1 < db/seed.sql
docker exec -i uniflow-db-test psql -U postgres -d uniflow -v ON_ERROR_STOP=1 < db/tests/smoke-test.sql

docker stop uniflow-db-test
```

Or, if you have `psql` installed and a database already running:

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/init.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/seed.sql
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/tests/smoke-test.sql
```

The same three commands run in the `database` job of the CI workflow against a
`postgres:16-alpine` service container.

## Resetting

The init scripts only run on an **empty** data directory. To re-seed from
scratch:

```bash
docker compose down -v   # removes the postgres_data volume
docker compose up postgres
```

## Notes

- `report_reader` is `NOLOGIN` by design: the Report service connects with the
  application user and runs `SET ROLE report_reader` for report queries, which
  guarantees it cannot write. No INSERT/UPDATE/DELETE grants exist for it.
- Emails use the `citext` type, so `Student1@Example.com` and
  `student1@example.com` collide on the unique index.
- `fees.student_id` / `fees.application_id` and `notifications.user_id` carry
  no foreign key on purpose: each service owns its data and must not depend on
  another service's schema (loose coupling).

