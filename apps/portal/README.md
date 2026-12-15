# @uniflow/portal

React 18 + Vite + React Router portal for students and registrars. Styling is
Tailwind CSS 4, compiled by `@tailwindcss/vite`.

## Layout

- `src/App.tsx` — providers (`ServiceStatusProvider`, `AuthProvider`) and the
  route table (`/login`, `/student`, `/student/applications/new`,
  `/student/applications/:applicationId/edit`, `/registrar`,
  `/registrar/applications/:applicationId`, fallback page)
- `src/components/RequireRole.tsx` — role guard; anonymous → `/login`, wrong
  role → the user's own home
- `src/components/AppShell.tsx` — header, account menu, sign-out, degradation
  banner, page frame
- `src/state/AuthContext.tsx` — login/logout, `/api/auth/me` session restore,
  JWT in `localStorage` (`uniflow.token`)
- `src/lib/api.ts` — `fetch` wrapper: attaches the Bearer token, maps the
  shared `{ error: { code, message, details } }` contract to `ApiError`, maps
  502/503 and network failures to `ServiceUnavailableError` and raises the
  global banner signal, clears the session on 401, and sends multipart
  `FormData` without forcing a JSON content type. `apiDownload` fetches a
  protected file as a `Blob` and returns an object URL so the token never
  appears in a URL.
- `src/lib/applications.ts` — application API calls and helpers (`isEditable`,
  `applicantName`, `formatTimestamp`) mirroring the snake_case contract
- `src/lib/documents.ts` — document types, `listDocuments`/`listOwnDocuments`/
  `uploadDocument`/`deleteDocument`, inline file checks (`preflightFile`),
  size/date formatting, and `downloadDocument`
- `src/lib/dashboard.ts` — pure student overview (registration stage, checklist
  counts, fee/notification totals) and registrar status-count derivations
- `src/components/DocumentChecklist.tsx` — per-application upload (document
  type + file), list, download and delete; inline rejection for unsupported
  types and files over 5 MB; read-only with a hint outside `DRAFT`/`RETURNED`
- `src/pages/` — login screen, student dashboard (own applications, registration
  stage, document checklist counts, pending/paid fees, unread notifications,
  submit/pay actions), application form (create/edit draft plus the document
  checklist, status timeline and registrar comment), My fees and sandbox
  checkout, notification centre, registrar queue (status counts, status filter,
  start-review action per row), registrar applicant detail (application data,
  document downloads, status timeline, start-review and review modal), registrar
  reports, not-found page

## Tailwind CSS 4

`src/styles.css` is the only global stylesheet:

```css
@import 'tailwindcss';
@source '../../../packages/design-system/src';
```

The `@source` line is required because Tailwind only detects files under this
Vite project by default and the shared design system lives at the repo root.
All page/layout styles are utility classes in TSX; there is no separate
component CSS to maintain.

## Run modes

The packaged demo needs no local Node process: `docker compose up -d --build
--wait` from the repository root serves the Vite build from an `nginx:alpine`
container behind the gateway at <http://localhost:8080>. The container's
`VITE_API_BASE_URL` defaults to empty (same-origin `/api`), so use the gateway
origin for the full app; `PORTAL_PORT` (default `5173`) is mainly for static
inspection and health checks. Set `VITE_API_BASE_URL=http://localhost:8080` in
`.env` before `up --build` if you also want the direct portal origin to work.

For hot reload, stop the Compose portal first so port `5173` is free:

```bash
docker compose stop portal
# from the repo root
npm run dev -w @uniflow/portal
```

Vite then proxies `/api` to the gateway on `http://localhost:8080`. Start the
rest of the stack with `docker compose up -d --build --wait` (or omit `portal`
from the service list). If the gateway is published elsewhere, set
`VITE_PROXY_TARGET` (for example `VITE_PROXY_TARGET=http://localhost:8088`) or
`VITE_API_BASE_URL` for an absolute API origin.

## Tests

```bash
npm test -w @uniflow/portal
```

- `tests/api.test.ts` — bearer header, shared error contract, 502/503 banner
  signal, 401 session clear, 204 handling
- `tests/routing.test.tsx` — anonymous redirects, role guards and cross-role
  bounces, invalid stored session, not-found route
- `tests/login.test.tsx` — student/registrar routing by role, inline 401 error,
  429 rate-limit message, empty-field validation
- `tests/applications.test.tsx` — dashboard listing and submit, draft creation,
  server-driven 400 when editing a submitted application, registrar queue
  filtered to `SUBMITTED`
- `tests/documents.test.tsx` — checklist listing, multipart PDF upload and list
  refresh, inline `.exe` rejection without an API call, server `400`/`409`
  messages, download links on the registrar applicant detail page
- `tests/dashboard.test.tsx` — student overview from tenant-scoped calls,
  optional-request degradation, inline shared-contract 400, global 503 banner
  without an unmount, registrar counts and reports entry point
- `tests/review.test.tsx`, `tests/payments.test.tsx`,
  `tests/notifications.test.tsx` — review modal, sandbox checkout and bell/
  notification-centre behaviour

The full 15-minute presentation script is in the repository root `README.md`.

