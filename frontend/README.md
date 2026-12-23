# @uniflow/front

React 18 + Vite + React Router portal for **students**, **registrars**, **admins**, and **IT support**, with shared UI components integrated under `src/design-system/`. Styling uses Tailwind CSS 4 compiled by `@tailwindcss/vite`.

## Layout

- `src/design-system/` — shared UI components (`Button`, `Input`, `Table`, `Card`, `Modal`, `StatusBadge`, `Timeline`)
- `src/App.tsx` — providers (`ServiceStatusProvider`, `AuthProvider`) and role-based routes:
  - Public: `/`, `/welcome`, `/login`, `/checkout/mock`
  - Shared authenticated: `/notifications`
  - Student: `/student`, `/student/applications/new`, `/student/applications/:applicationId/edit`, `/student/fees`, `/student/help`
  - Registrar: `/registrar`, `/registrar/applications/:applicationId`, `/registrar/reports`
  - Admin: `/admin` (Users search/filter/CRUD, Applications read-only, Payments oversight + Verify Chapa, Settings, Announcements, Audit Log) and `/registrar/reports`
  - IT Support: `/it` (System Health, Password Reset, Audit Log)
- `src/components/` — `AppShell`, `RequireAuth`, `RequireRole` (`role` or `roles[]`), `DocumentChecklist`, `NotificationsBell`, `IndexRedirect`, `Loading`
- `src/state/AuthContext.tsx` — login/logout, `/api/auth/me` restore, JWT in `localStorage` (`uniflow.token`), BFCache & cross-tab logout hardening
- `src/lib/api.ts` — `fetch` wrapper attaching Bearer tokens, mapping `502`/`503` to `ServiceUnavailableError`, and downloading files with `Content-Disposition`
- `src/pages/` — landing, login (with password visibility toggle), student/registrar/admin/IT dashboards, application form, fees + downloadable UniFlow receipt, help guidelines, mock checkout, notifications, and reports

## Local Development Modes

Copy `.env.example` to `.env`:

- **Mode A (Local Vite → Render backend):** set `VITE_API_BASE_URL=https://<your-gateway>.onrender.com` (no trailing slash).
- **Mode B (Local Vite → Local Docker gateway):** leave `VITE_API_BASE_URL` empty and set `VITE_PROXY_TARGET=http://localhost:8080`.

```bash
npm run dev -w @uniflow/front
```

Vite serves the frontend on `http://localhost:5173`.

## Build & Tests

```bash
npm run build -w @uniflow/front
npm test -w @uniflow/front
```
