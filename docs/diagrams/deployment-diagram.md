# Deployment diagram

Mermaid source for the Compose topology. One `docker compose up --build` from a
clean checkout starts every box below on the `uniflownet` bridge network. All values
marked `${...}` come from `.env` (template: `.env.example`).

```mermaid
flowchart TB
  Browser["Browser / reviewer"]

  subgraph Host["Host ports from .env"]
    GWPort["GATEWAY_PORT (default 8080)"]
    PortalPort["PORTAL_PORT (default 5173)"]
    MailPort["MailHog UI :8025"]
    DebugPorts["Per-service debug ports :3001–:3006"]
  end

  subgraph Compose["docker compose · uniflownet"]
    Gateway["gateway · nginx:alpine · :8080"]

    subgraph Apps["Multi-stage builds"]
      Portal["portal · Vite build → nginx:alpine · :80"]
      Auth["auth · node:20-alpine · :3001"]
      Applications["applications · node:20-alpine · :3002"]
      Documents["documents · node:20-alpine · :3003"]
      Payments["payments · node:20-alpine · :3004"]
      Notifications["notifications · node:20-alpine · :3005"]
      Reports["reports · node:20-alpine · :3006"]
    end

    subgraph Infra["Infrastructure"]
      PG[("postgres:16-alpine · :5432")]
      Redis[("redis:7-alpine · :6379")]
      MinIO[("MinIO S3 · :9000 / console :9001")]
      MailHog["MailHog · SMTP :1025 / UI :8025"]
      Seed["minio-seed · one-shot"]
    end

    Volumes[("Named volumes: postgres_data, minio_data")]
  end

  Browser --> GWPort --> Gateway
  Browser --> PortalPort --> Portal
  Browser --> MailPort --> MailHog
  Browser --> DebugPorts --> Apps
  Gateway -- "/api/auth/*" --> Auth
  Gateway -- "/api/applications*" --> Applications
  Gateway -- "/api/documents*" --> Documents
  Gateway -- "/api/fees*, /api/payments/*" --> Payments
  Gateway -- "/api/notifications*" --> Notifications
  Gateway -- "/api/reports*" --> Reports
  Gateway -- "/" --> Portal
  Auth & Applications & Documents & Payments & Notifications & Reports --> PG
  Applications & Payments & Notifications --> Redis
  Documents --> MinIO
  Notifications -- SMTP --> MailHog
  Reports -- "report_reader (read only)" --> PG
  Seed -- "seed placeholder PDFs" --> MinIO
  PG --- Volumes
  MinIO --- Volumes
```

## Deployable inventory

| Service | Image / build | Internal port | Published port | Healthcheck | Waits for |
|---|---|---:|---:|---|---|
| `postgres` | `postgres:16-alpine` | 5432 | 5432 | `pg_isready` | — |
| `redis` | `redis:7-alpine` | 6379 | 6379 | `redis-cli ping` | — |
| `minio` | pinned Elestio repack of the same MinIO release (with `mc`) | 9000, 9001 | 9000, 9001 | `mc ready local` | — |
| `mailhog` | `mailhog/mailhog:latest` | 1025, 8025 | 1025, 8025 | HTTP GET `:8025` | — |
| `minio-seed` | same MinIO image, `scripts/seed-minio.sh` | — | — | one-shot, `restart: "no"` | healthy MinIO |
| `gateway` | `nginx:alpine` + mounted `backend/gateway/nginx.conf` | 8080 | `${GATEWAY_PORT:-8080}` | `GET /healthz` | all services and portal |
| `auth` | root context → `backend/auth/Dockerfile` | 3001 | `${AUTH_PORT:-3001}` | `GET /healthz` | healthy Postgres |
| `applications` | root context → `backend/applications/Dockerfile` | 3002 | `${APPLICATIONS_PORT:-3002}` | `GET /healthz` | healthy Postgres, Redis |
| `documents` | root context → `backend/documents/Dockerfile` | 3003 | `${DOCUMENTS_PORT:-3003}` | `GET /healthz` | healthy Postgres, MinIO |
| `payments` | root context → `backend/payments/Dockerfile` | 3004 | `${PAYMENTS_PORT:-3004}` | `GET /healthz` | healthy Postgres, Redis |
| `notifications` | standalone `./notification` context → `notification/Dockerfile` | 3005 | `${NOTIFICATIONS_PORT:-3005}` | `GET /healthz` | healthy Postgres, Redis; started MailHog |
| `reports` | root context → `backend/reports/Dockerfile` | 3006 | `${REPORTS_PORT:-3006}` | `GET /healthz` | healthy Postgres |
| `portal` | root context → `front/Dockerfile` (Vite → `nginx:alpine`) | 80 | `${PORTAL_PORT:-5173}` | `GET /healthz` | — |

## Container build contract

- **Services:** `FROM node:20-alpine AS build` installs only the relevant
  workspace from the committed lockfile and runs `tsc`. The runtime stage is
  `node:20-alpine`, `NODE_ENV=production`, `USER node`, copies only `dist`,
  `package.json` and production `node_modules`, declares `EXPOSE`, a
  `HEALTHCHECK` and `CMD ["node", "dist/index.js"]`.
- **Portal:** build stage runs the design-system and Vite builds; the runtime
  stage copies `dist` into `nginx:alpine`, adds an SPA fallback and `/healthz`,
  and serves static assets with long-lived cache headers.
- **Context:** `backend/*` and `front/` builds use the repository root so shared workspaces and lockfile are available, while standalone `notification/` uses `./notification` as its own isolated build context; `.dockerignore` excludes Git data, `node_modules`, `dist`, logs and `.env`.
- **Configuration:** no secret is baked into an image. Compose injects
  `DATABASE_URL`, `JWT_SECRET`, S3, SMTP, Redis and internal-key values at
  runtime from `.env`; `VITE_API_BASE_URL` is the only build arg and defaults to
  empty so `/api` stays same-origin through the gateway.

## Verification commands

```bash
npm run verify:compose                 # 12 required services + config parse
docker compose up -d --build --wait    # fresh-clone smoke start
npm run test:integration               # flow suite against :8080
bash scripts/integration.sh            # includes stopped-service 502 pass
docker compose down -v                 # remove stack and named volumes
```

