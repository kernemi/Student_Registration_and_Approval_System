# @uniflow/front

React 18 + Vite + React Router portal for students and registrars, with the
shared UI components integrated directly under `src/design-system/`. Styling uses
Tailwind CSS 4 compiled by `@tailwindcss/vite`.

## Layout

- `src/design-system/` — shared UI components (`Button`, `Input`, `Table`,
  `Card`, `Modal`, `StatusBadge`, `Timeline`)
- `src/App.tsx` — providers (`ServiceStatusProvider`, `AuthProvider`) and route
  table (`/`, `/login`, `/student`, `/registrar`, notifications, fees, reports)
- `src/components/RequireRole.tsx` — role guard (`student` vs `registrar`)
- `src/components/AppShell.tsx` — header, navigation, sign-out, degradation
  banner
- `src/state/AuthContext.tsx` — login/logout, `/api/auth/me` restore, JWT in
  `localStorage` (`uniflow.token`)
- `src/lib/api.ts` — `fetch` wrapper attaching Bearer tokens and mapping
  `502`/`503` to `ServiceUnavailableError`
- `src/pages/` — landing, login, student/registrar dashboards, application form,
  fees/mock checkout, notifications, and registrar reports

## Local development

```bash
npm run dev -w @uniflow/front
```

Vite serves the frontend on `http://localhost:5173` and proxies `/api` to the
Nginx gateway on `http://localhost:8080`.

## Tests

```bash
npm test -w @uniflow/front
```
