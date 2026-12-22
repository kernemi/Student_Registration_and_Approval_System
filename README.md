# UniFlow — Student Registration and Approval System

Repository organized into three main folders:

| Folder | Purpose |
|---|---|
| `backend/` | Core backend services (`auth`, `applications`, `documents`, `payments`, `reports`), shared `auth-middleware`, Nginx `gateway`, `db/` (PostgreSQL schemas, seed, smoke tests), `contracts/` (OpenAPI + AsyncAPI), `scripts/`, `tests/` (contract + integration), and backend `.env` / `.env.example`. |
| `notification/` | Standalone notification microservice with its own `package.json`, `Dockerfile`, JWT/CORS/SSL middleware, Redis event subscriber, SMTP mailer, tests, and `.env.example`. |
| `frontend/` | React 18 + Vite + Tailwind CSS 4 web portal with integrated `src/design-system/`, `tests/`, `vercel.json`, `Dockerfile`, and `.env.example`. |
