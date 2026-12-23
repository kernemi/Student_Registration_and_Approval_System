# UniFlow — Student Registration and Approval System

Repository organized into two main folders:

| Folder | Purpose |
|---|---|
| `backend/` | All 6 backend microservices (`auth`, `applications`, `documents`, `payments`, `reports`, and standalone `notification/`), shared `auth-middleware`, Nginx `gateway`, `db/` (PostgreSQL schemas, seed, smoke tests), `contracts/` (OpenAPI + AsyncAPI), `scripts/`, `tests/` (contract + integration), and backend `.env` / `.env.example`. |
| `frontend/` | React 18 + Vite + Tailwind CSS 4 web portal (roles: `student`, `registrar`, `admin`, `it`) with integrated `src/design-system/`, `tests/`, `vercel.json`, `Dockerfile`, and `.env.example`. |

Full project overview, setup, demo accounts, architecture, QA report, and deployment guides live outside this folder in [`../README.md`](../README.md) and [`../docs/README.md`](../docs/README.md).
