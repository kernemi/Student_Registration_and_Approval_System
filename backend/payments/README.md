# @uniflow/payments

Fees and sandbox payments. The registrar creates one pending fee per approved
application; a student starts a checkout for their own pending fee; the
provider callback is verified and processed exactly once; a verified payment
marks the fee paid and publishes `payment.completed` on Redis so the
Notification service and the application registration consumer can react.

## Endpoints

All routes are served under `/api/fees` and `/api/payments` behind the gateway.
Except for the provider callback, they require a Bearer token.

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/fees` | registrar | `201` pending fee; `400` invalid body; `403` student; `409` `FEE_EXISTS` |
| `GET` | `/api/fees/me` | student | `200` own fees (pending and paid) |
| `POST` | `/api/payments/checkout` | student | `200 { reference, checkoutUrl }`; `403` another student's fee; `404` unknown fee; `409` `FEE_ALREADY_PAID` |
| `POST` | `/api/payments/callback` | provider signature | `200 { ok, reference }`; `400` `INVALID_PAYMENT` / `UNKNOWN_REFERENCE` / `PAYMENT_REJECTED` |
| `POST` | `/internal/fees` | `X-Internal-API-Key` | `200` existing or created fee (idempotent on `application_id`); `401`; `400` validation |
| `GET` | `/healthz` | none | `200 { service: "payments", status: "ok" }` |

`POST /internal/fees` is the approval hook the Application service calls after
a registrar approves. It is not routed by the gateway, never accepts a user
JWT, and returns the existing fee on a retry so one application can never have
two fees.

Errors use the shared contract: `{ error: { code, message, details? } }`.

## Provider adapter (design.md §6)

The service depends only on the `PaymentProvider` interface
(`src/providers/types.ts`):

```ts
interface PaymentProvider {
  readonly name: 'mock' | 'chapa';
  initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }>;
  verifyCallback(input: CallbackVerificationInput): Promise<{ ok: boolean; reason?: string }>;
}
```

`PAYMENT_PROVIDER=mock|chapa` selects the adapter at startup; no service code
changes. The mock adapter redirects to the portal-local `/checkout/mock` sandbox
page and signs the callback with HMAC-SHA256 of `reference|amount` (amount
rendered with two decimals) using `PAYMENT_SIGNING_SECRET`. The Chapa adapter is
a stub that requires `CHAPA_SECRET` and uses the same interface.

## Verification and idempotency (Property 8)

A callback is accepted only when **both** checks pass:

1. the HMAC signature matches the configured secret, and
2. the callback amount equals the server-side `payments.fees.amount`.

The request amount is never trusted as the source of truth. `payments.reference`
is `UNIQUE`, and completion runs in a transaction that locks the payment row: a
replayed callback for an already verified reference returns the original result
without side effects. A rejected signature marks an `initiated` payment
`rejected` and leaves the fee `pending`.

On success the service publishes `payment.completed`
(`contracts/asyncapi/payment.completed.yaml`) on the `payment.completed` Redis
channel. The payload is validated against the schema before publishing.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `JWT_SECRET` | dev-only value; required when `NODE_ENV=production` | token verification |
| `PORT` | `3004` | HTTP port |
| `REDIS_URL` | `redis://localhost:6379` | event publishing |
| `PAYMENT_PROVIDER` | `mock` | `mock` or `chapa` |
| `PAYMENT_SIGNING_SECRET` | dev-only value; required when `NODE_ENV=production` | callback HMAC |
| `CHAPA_SECRET` | empty | required when `PAYMENT_PROVIDER=chapa` in production |
| `PAYMENT_CALLBACK_URL` | `/api/payments/callback` | callback URL passed to the adapter |
| `INTERNAL_API_KEY` | dev-only value; required in production | shared secret for `POST /internal/fees` |
| `PORTAL_BASE_URL` | empty (same origin) | base for the mock sandbox URL |

## Local development

```bash
# from the repo root
docker compose up -d postgres redis
npm run dev -w @uniflow/payments
```

## Manual sandbox demo

1. Log in as `registrar@example.com` / `password123` and create a fee for an
   approved application (or use the seeded pending fees).
2. Log in as `student1@example.com` / `password123`, open **Fees**, and press
   **Pay**. The portal opens `/checkout/mock` with the server-signed amount.
3. Press **Pay** to post a valid callback (fee becomes paid), or **Simulate
   failure** to post a tampered signature (400 `INVALID_PAYMENT`).
4. Replaying the valid callback returns `200 { ok: true }` and publishes no
   second event.

