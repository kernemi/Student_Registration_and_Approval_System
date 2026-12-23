# @uniflow/payments

Fees, payments, receipts, and admin payment oversight. Supports **MockProvider** (local signed sandbox) and **ChapaProvider** (auto-detects Chapa v2 `CHAPA_TEST_PRIV_*` and v1 `CHASECK_TEST-*` sandbox APIs). Verified payments mark fees `paid` and publish `payment.completed` on Redis.

## Endpoints

Served under `/api/fees` and `/api/payments` behind the gateway (`POST /internal/fees` is internal-only).

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/fees` | `registrar` | `201` pending fee; `409 FEE_EXISTS` |
| `GET` | `/api/fees/me` | `student` | `200` own fees |
| `POST` | `/api/payments/checkout` | `student` | `200 { reference, checkoutUrl }`; `422 PAYMENT_PROVIDER_ERROR` on upstream errors |
| `POST` | `/api/payments/callback` | HMAC signature | `200 { ok, reference }`; verifies signature & server-side amount (idempotent) |
| `POST` | `/api/payments/chapa/webhook` | Chapa webhook | `200` verifies transaction server-side against Chapa |
| `GET` | `/api/payments/chapa/verify` | `student` | `200` verifies student's Chapa transaction after return redirect |
| `GET` | `/api/payments/fees/:feeId/receipt` | owner or `admin` | `200` receipt metadata (including Chapa reference when available) |
| `GET` | `/api/payments/admin/overview` | `admin` | `200` all fees, latest payment references, and collected/pending totals |
| `POST` | `/api/payments/admin/verify` | `admin` | `200` manually verify a stuck pending Chapa payment |
| `POST` | `/internal/fees` | `X-Internal-API-Key` | `200` idempotent fee creation called by `applications` on approval |
| `GET` | `/healthz` | none | `200 { service: "payments", status: "ok" }` |

## Chapa v2 vs v1 Auto-Detection (`src/providers/chapaProvider.ts`)

- **Chapa v2 (`CHAPA_TEST_PRIV_*`):** `https://api.chapa.global/v2/payments/hosted`, integer cents, 20-char `merchant_reference`, `Idempotency-Key`, `service_fee`-aware amount verification. Requires an `https://` `return_url` (ignores `http://localhost` and falls back to `PAYMENT_CALLBACK_URL` origin).
- **Chapa v1 (`CHASECK_TEST-*`):** `https://api.chapa.co/v1/transaction/initialize` and `/verify/:ref`.
- **Mock (`PAYMENT_PROVIDER=mock`):** redirects to `/checkout/mock` with HMAC-SHA256 signature.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | required in production | Token verification |
| `REDIS_URL` | `redis://localhost:6379` | Event publishing |
| `PAYMENT_PROVIDER` | `mock` | `mock` or `chapa` |
| `PAYMENT_SIGNING_SECRET` | required in production | HMAC signing for mock callbacks |
| `CHAPA_SECRET` | empty | Required when `PAYMENT_PROVIDER=chapa` in production |
| `PORTAL_BASE_URL` | empty | Frontend origin for redirect/return URL (must be `https://` for Chapa v2) |
| `PAYMENT_CALLBACK_URL` | `/api/payments/callback` | Callback / webhook URL |
| `INTERNAL_API_KEY` | required in production | Shared secret for `POST /internal/fees` |
| `CORS_ORIGIN` | `*` in Docker | Allowed browser origins |
| `PORT` | `3004` | HTTP port |

## Tests

From `student-registration/`:
```bash
npm test -w @uniflow/payments
```
