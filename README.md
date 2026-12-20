# UniFlow — Student Registration and Approval System

Full-stack student registration platform: students submit applications and upload documents, registrars review and approve/reject/return them, approved students pay via **Chapa** (or local mock checkout), and verified payments trigger `payment.completed` events to finalize registration and send notifications.

All data is synthetic.

---

## Project Layout (3 Folders)

| Folder | Contents |
|---|---|
| `backend/` | Core microservices (`auth`, `applications`, `documents`, `payments`, `reports`), shared `auth-middleware`, Nginx `gateway`, `db/` (`init.sql`, `seed.sql`, smoke test), `contracts/` (OpenAPI + AsyncAPI), `scripts/`, and `tests/` (contract + integration) |
| `notification/` | Standalone notification microservice (own `package.json`, `Dockerfile`, JWT/CORS/SSL middleware, Redis subscriber, SMTP mailer, tests) |
| `frontend/` | React 18 + Vite + Tailwind CSS 4 portal (integrated `src/design-system/`, `vercel.json`, `Dockerfile`, tests) |

*(Documentation files live outside this folder in `../docs/`.)*

---

## Cloud Deployment (Option B: Free Tier Stack)

Deploy **backend first**, then **frontend**:

### 1. Provision Managed Services
1. **PostgreSQL — Neon:** Create a database, copy the `DATABASE_URL` (`?sslmode=require`), and run once:
   ```bash
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/init.sql
   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f backend/db/seed.sql
   ```
2. **Redis — Upstash:** Create a Redis database and copy the `rediss://...` URL (`REDIS_URL`).
3. **Object Storage — Cloudflare R2:** Create a bucket named `documents`, create an S3 API token, and note:
   - `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`
   - `S3_REGION=auto`
   - `S3_ACCESS_KEY` / `S3_SECRET`
4. **Email SMTP — Brevo / Mailtrap / Resend SMTP:** Note `SMTP_HOST`, `SMTP_PORT` (`587` or `465`), `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, and verified `SMTP_FROM`.

### 2. Deploy Backend + Notification on Render
Use [`render.yaml`](render.yaml) (Blueprint) or create the 7 Docker web services on Render:
- `uniflow-auth`, `uniflow-applications`, `uniflow-documents`, `uniflow-payments`, `uniflow-reports`, `uniflow-notifications`, and `uniflow-gateway`.
- Share the same `DATABASE_URL` (Neon), `REDIS_URL` (Upstash), `JWT_SECRET`, `INTERNAL_API_KEY`, and set `CORS_ORIGIN` to your Vercel URL (or `*` initially, then restrict to your Vercel domain).
- On `uniflow-applications`, set `PAYMENTS_URL` to your Render `uniflow-payments` URL.
- On `uniflow-payments`, set `PAYMENT_PROVIDER=chapa`, `CHAPA_SECRET=CHASECK_TEST-...`, `PORTAL_BASE_URL=<your-vercel-url>`, and `PAYMENT_CALLBACK_URL=https://<gateway-url>/api/payments/chapa/webhook`.
- On `uniflow-gateway`, set `AUTH_URL`, `APPLICATIONS_URL`, `DOCUMENTS_URL`, `PAYMENTS_URL`, `NOTIFICATIONS_URL`, and `REPORTS_URL` to each service's Render URL.

### 3. Deploy Frontend on Vercel
1. Import the repo with **Root Directory** = `frontend`.
2. Framework preset: **Vite** (`frontend/vercel.json` handles SPA routing).
3. Set environment variable `VITE_API_BASE_URL=https://<your-uniflow-gateway>.onrender.com`.
4. Deploy, then update `CORS_ORIGIN` and `PORTAL_BASE_URL` on Render with your Vercel URL.

---

## Local Development (Docker Compose)

```bash
cp .env.example .env
docker compose up -d --build
```

- Portal: <http://localhost:8080>
- MailHog: <http://localhost:8025>
- MinIO Console: <http://localhost:9001> (`minioadmin` / `minioadmin`)

Seeded accounts (password: `password123`):
| Email | Role |
|---|---|
| `student1@example.com` | student |
| `student2@example.com` | student |
| `student3@example.com` | student (Kernemi Kidane) |
| `student4@example.com` | student (Lidiya Abebe) |
| `registrar@example.com` | registrar |

---

## Verification Commands

```bash
npm run lint
npm run build
npx vitest run --testTimeout=20000
npm run test:notification
npm run verify:compose
```
