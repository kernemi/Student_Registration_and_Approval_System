# UniFlow — Student Registration and Approval System

SWEG5107 Software Component Design group project. Students apply online and
upload documents, a registrar reviews and approves/rejects/returns each
application, approved students pay a sandbox registration fee, and the verified
`payment.completed` event completes registration and triggers a standalone
notification microservice (in-app alert + MailHog email).

**All data is synthetic. No real money is processed.**

---

## 1. Project Organization (4 Independent Classifications)

| Folder | Role | Independence / Entrypoint |
|---|---|---|
| [`front/`](front/README.md) | React 18 + Vite + React Router + Tailwind CSS 4 UI (`src/design-system/` integrated directly inside `front/src/`) | Own `package.json`, `vite.config.ts`, `tsconfig.json`, `Dockerfile`, `nginx.conf`, `.env.example` |
| [`backend/`](backend/README.md) | Core domain services (`auth`, `applications`, `documents`, `payments`, `reports`), shared `auth-middleware`, and Nginx `gateway` | Each service has its own `package.json`, `tsconfig.json`, `Dockerfile`, and `tests/` |
| [`notification/`](notification/README.md) | **Standalone notification microservice** (in-app notifications + MailHog SMTP triggered by Redis Pub/Sub events) | Completely decoupled: own `package.json`, `package-lock.json`, `Dockerfile` (`./notification` build context), ESLint/Vitest/TS configs, `.env.example`, and built-in JWT guard (`src/middleware/auth.ts`) |
| [`db/`](db/README.md) | PostgreSQL 16 schema-per-service initialization (`init.sql`), synthetic seed (`seed.sql`), and SQL constraint smoke tests | Self-contained SQL initialization and smoke-test suite |

Supporting folders at root:
- `contracts/` — OpenAPI 3.1 REST (`contracts/openapi/openapi.yaml`) and AsyncAPI event contracts (`contracts/asyncapi/*.yaml`)
- `docs/` — [`documentation index`](docs/README.md): tool plan, UML ball-and-socket diagram, state machine diagram, interface tables, and reuse evaluation
- `tests/` — Cross-service contract tests (`tests/contract/`) and live stack integration suite (`tests/integration/`)
- `scripts/` — MinIO seed script (`seed-minio.sh`) and Compose integration runner (`integration.sh`)

---

## 2. Prerequisites

| Requirement | Needed for | Notes |
|---|---|---|
| Docker Engine 24+ with Compose v2 (`docker compose`) | Full local stack & live integration tests | Docker Desktop on Windows/macOS; daemon must be running. |
| Git | Fresh clone | Repository URL below. |
| Node.js 20+ and npm 10+ | Local `lint`, `test`, `build` | Not required for Docker-only runs. |
| Free host ports | Full stack | `8080` (gateway), `5173` (front static), `8025` (MailHog UI), `9000/9001` (MinIO), `5432` (Postgres), `6379` (Redis), `3001–3006` (service debug ports). |

Check versions with `docker --version`, `docker compose version`, `node -v`, and `npm -v`.

---

## 3. Quick Start (Fresh Clone with Local Docker)

```bash
git clone https://github.com/kernemi/-Student_Registration_and_Approval_System.git
cd student-registration
cp .env.example .env          # edit ports/secrets if needed; never commit .env
docker compose up -d --build
docker compose ps
```

*(Note: `minio-seed` is a one-shot container that uploads 4 demo document objects and exits with code `0`; omit `--wait` when starting manually so Compose does not treat its clean exit as a failure.)*

Open **<http://localhost:8080>**. The Nginx gateway serves `front/` at `/` and routes every `/api/*` call to the backend services and standalone `notification/` microservice.

| URL | What it is |
|---|---|
| <http://localhost:8080> | UniFlow Portal (through Nginx gateway) |
| <http://localhost:8080/healthz> | Gateway self-check |
| <http://localhost:8025> | MailHog inbox (payment confirmation emails) |
| <http://localhost:9001> | MinIO Console (`minioadmin` / `minioadmin`) |
| `http://localhost:3001–3006/healthz` | Direct service health checks (`3005` = standalone `notification/`) |

Stop and keep data with `docker compose down`, or wipe volumes to re-seed cleanly with `docker compose down -v`.

If host port `8080` is busy, set `GATEWAY_PORT=8088` in `.env` and open `http://localhost:8088`.

### Environment Variables (`.env.example`)

| Group | Variables | Purpose |
|---|---|---|
| Database | `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | Local PostgreSQL container & connection strings |
| Security | `JWT_SECRET`, `JWT_EXPIRES_IN`, `RATE_LIMIT_MAX`, `INTERNAL_API_KEY`, `PAYMENT_SIGNING_SECRET` | HS256 JWT signing, login rate limit (5/15 min), internal approval hook, callback HMAC |
| Payment | `PAYMENT_PROVIDER`, `CHAPA_SECRET`, `PAYMENT_CALLBACK_URL`, `REGISTRATION_FEE_AMOUNT`, `REGISTRATION_FEE_DESCRIPTION` | Mock checkout by default; Chapa sandbox adapter selectable via env |
| Storage / Mail | `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD`, `MINIO_BUCKET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_FROM`, `NOTIFICATION_EMAILS` | Local MinIO object storage and MailHog email capture |
| Ports | `GATEWAY_PORT`, `PORTAL_PORT`, `AUTH_PORT`, `APPLICATIONS_PORT`, `DOCUMENTS_PORT`, `PAYMENTS_PORT`, `NOTIFICATIONS_PORT`, `REPORTS_PORT` | Host port mappings |
| Frontend | `VITE_API_BASE_URL`, `VITE_PROXY_TARGET` | Empty = same-origin `/api` through Nginx gateway |

---

## 4. Seeded Demo Accounts (`db/seed.sql`)

| Email | Role | Password |
|---|---|---|
| `student1@example.com` | student | `password123` |
| `student2@example.com` | student | `password123` |
| `registrar@example.com` | registrar | `password123` |

---

## 5. Standalone `notification/` Microservice & Event Flow

`notification/` runs as an independent microservice with its own `package.json`, `package-lock.json`, `Dockerfile`, JWT middleware (`notification/src/middleware/auth.ts`), and test suite (`17` tests):

1. Registrar approves an application → `backend/applications` calls `backend/payments` `POST /internal/fees` (`X-Internal-API-Key`), records `APPROVED`, publishes `application.reviewed`, and transitions to `AWAITING_PAYMENT`.
2. Student pays via `/checkout/mock` → `backend/payments` verifies the HMAC signature and server-side fee amount, marks the fee `paid`, and publishes `payment.completed` on Redis Pub/Sub.
3. `backend/applications` consumes `payment.completed` and transitions `AWAITING_PAYMENT → REGISTERED` (guarded by the pure state machine in `backend/applications/src/stateMachine.ts`).
4. **Standalone `notification/`** consumes both `payment.completed` and `application.reviewed`, validates payloads against `contracts/asyncapi/`, deduplicates by unique `event_id` (`ON CONFLICT DO NOTHING`), persists the in-app notification, and sends one email via MailHog (`:8025`).

---

## 6. Running & Testing Each Classification Independently

### Install dependencies once
```bash
npm ci
cd notification && npm install && cd ..
```

### Run checks per classification
- **Frontend (`front/`):**
  ```bash
  npm run test:front
  npm run build:front
  npm run dev -w @uniflow/front        # local Vite dev server on :5173
  ```
- **Backend (`backend/`):**
  ```bash
  npm run test:backend
  npm run build:backend
  ```
- **Standalone Notification (`notification/`):**
  ```bash
  cd notification
  npm run lint
  npm test
  npm run build
  ```
  Or from root: `npm run test:notification`
- **Database (`db/`):**
  See [`db/README.md`](db/README.md) to run `init.sql`, `seed.sql`, and `db/tests/smoke-test.sql`.

### Full Repo & Integration Verification
```bash
npm run lint                            # ESLint across front/, backend/, tests/, and notification/
npx vitest run --testTimeout=20000      # 31 files / 219 tests across front/, backend/, and contracts
npm run test:notification               # 4 files / 17 tests in standalone notification/
npm run build                           # builds front/, backend/*, and notification/
npm run verify:compose                  # validates docker-compose.yml (12 services)
```

Live compose integration suite (requires running Docker stack):
```bash
docker compose up -d --build
npm run test:integration                # tests/integration/flow.test.ts (auto-loads .env)
```

If repeated logins return `429`, restart the auth container (`docker compose restart auth`) to reset the 5-attempt/15-min rate limiter.

---

## 7. Fifteen-Minute Demo Script

1. **Intro (2 min):** Problem scope, 4-folder architecture (`front/`, `db/`, `backend/`, standalone `notification/`), synthetic data only.
2. **Architecture (3 min):** [`docs/diagrams/component-diagram.md`](docs/diagrams/component-diagram.md), [`docs/diagrams/state-machine.md`](docs/diagrams/state-machine.md), `contracts/`, and standalone `notification/` decoupling.
3. **Live Demo (7 min):**
   - Sign in as `registrar@example.com` → filter queue, inspect documents, start review, approve (`APPROVED → AWAITING_PAYMENT` + fee created).
   - Open **Reports**, filter by status/department, download PDF and XLSX.
   - Sign in as `student1@example.com` → upload/submit `RETURNED` application, open **My fees**, complete mock checkout → `payment.completed` → `REGISTERED` badge + notification bell + MailHog email (`:8025`).
   - Run `docker compose stop notifications`, reload portal to show graceful `502` banner without crashing, then `docker compose start notifications`.
4. **Testing & Wrap-up (3 min):** GitHub Actions CI (`verify`, `notification`, `database`, `integration`), contract & property tests, reuse evaluation ([`docs/reuse.md`](docs/reuse.md)).
