# Component reuse evaluation (Chapter 5 criteria)

The course asks reused components to be justified against **functionality,
cost, quality and maintainability**. "Build" was rejected where a mature,
free component already satisfies the need; the team kept a thin adapter at each
boundary so a replacement does not leak into domain code.

## Required reused components

| Reused component | Where it is used | Functionality | Cost | Quality | Maintainability |
|---|---|---|---|---|---|
| **MinIO** | `backend/documents`, Compose `minio` and `minio-seed` | S3-compatible `PutObject`/`GetObject`/`DeleteObject` for PDF/JPG/PNG, plus console and `mc` readiness check. SHA-256 keys give duplicate detection without a bespoke blob server. | Self-hosted open source; no cloud storage bill and no external account for the demo. | Mature S3 implementation, standard SDK, healthcheckable; pinned image digest makes the stack reproducible. | Documents depend only on the small `DocumentStorage` interface; swapping to another S3 provider needs no service-code change. |
| **MailHog** | `notification/`, Compose `mailhog` | Dev SMTP sink on `:1025` plus web inbox on `:8025`; captures the payment email without delivering real mail. | Free, zero-config container; avoids SMTP credentials, sending quotas and privacy risk. | Stable, widely used in CI/dev workflows; demo evidence is visible in a browser. | Nodemailer talks to an `EmailSender` port; MailHog is selected by `SMTP_HOST`, so production SMTP can replace it via `.env` only. |
| **pdfkit** | `backend/reports/src/exporters/pdf.ts` | Streams a valid PDF for filtered application rows, including the empty-report case. | Free BSD-licensed library; no licence fee or hosted conversion service. | Mature PDF generator with predictable byte-level output that tests can assert (`%PDF-`). | Export logic is isolated behind the report service; formatting changes stay in one exporter. |
| **exceljs** | `backend/reports/src/exporters/xlsx.ts` | Builds a real `.xlsx` workbook with headers and rows from the same filter result as PDF. | Free MIT-licensed library; no spreadsheet server required. | Maintained, widely deployed, produces files Excel/LibreOffice open cleanly, including an empty sheet. | One exporter per format behind the report API; a format change does not alter query or auth code. |
| **bcrypt (`bcryptjs`)** | `backend/auth` and seeded password hashes | One-way password hashing and constant-time comparison; cost-10 hashes in `db/seed.sql`. | Free open source; no paid identity provider. | De-facto password-hashing standard; property test verifies hash/compare round trips and rejects wrong passwords. | Hashing is confined to the Auth repository; `bcryptjs` is pure JS, so containers need no native build toolchain. |
| **jsonwebtoken** | `backend/auth`, `backend/auth-middleware`, `notification/` | HS256 signed, expiring JWTs carrying `id`, `name` and `role`; verified across backend services and standalone notification. | Free MIT-licensed library; no external auth service or per-user licence. | Standard, well-audited JOSE implementation; property test covers sign/verify, wrong secret and expiry. | Token checks are shared by `@uniflow/auth-middleware` in `backend/` and self-contained in standalone `notification/` so it stays decoupled. |
| **PaymentProvider adapter** (MockProvider default, ChapaProvider stub) | `backend/payments/src/providers/` | `initCheckout` and `verifyCallback` implemented by both providers; mock posts a signed HMAC callback to the portal sandbox, no real money moves. | Zero external cost in the default demo; Chapa sandbox can be enabled later without a new service. | The interface enforces server-side amount checks and signature verification; Property 8 covers tampering and replay idempotency. | `PAYMENT_PROVIDER` selects the implementation; Payments service code is unchanged when switching, satisfying Requirements 5.6. |

```ts
// The seam that makes the provider reusable and replaceable.
export interface PaymentProvider {
  readonly name: 'mock' | 'chapa';
  initCheckout(input: {
    reference: string;
    amount: number;
    description: string;
    callbackUrl: string;
  }): Promise<{ checkoutUrl: string }>;
  verifyCallback(payload: {
    reference: string;
    signature: string;
    amount: number;
    feeAmount: number;
  }): Promise<{ ok: boolean; reason?: string }>;
}
```

## Additional supporting reuse (for the report citations table)

| Component | Role | Why reusable |
|---|---|---|
| **PostgreSQL** | Four service schemas plus `report_reader` | ACID transactions, constraints and partial grants replace hand-built persistence and access control. |
| **Redis Pub/Sub** | `payment.completed`, `application.reviewed` | Standard, low-latency event bus; publishers and consumers share only an AsyncAPI payload. |
| **Nginx** | Mediated gateway and static portal host | Prefix routing, runtime DNS resolution and a JSON 502 fallback in one small config; no custom proxy code. |
| **React + Vite + React Router** | Portal and role-based routing | Mature UI stack with fast builds; screens composed from one shared design-system package. |
| **Express + zod + multer + nodemailer** | Service HTTP layer, validation, multipart upload, SMTP | Small, well-understood libraries with typed adapters, avoiding framework lock-in. |
| **Vitest + fast-check + Supertest** | Unit, property and API tests | One runner for generated inputs and in-process HTTP tests across `front/`, `backend/`, and standalone `notification/`. |
| **Mermaid + Docker Compose + GitHub Actions** | Diagrams, packaging, CI | Version-controlled evidence that a fresh clone can be built, tested and explained. |
| **OpenCode AI agent** | Scaffolding review, property-test ideas, documentation drafting | Accelerated consistency checks across services and docs; every suggestion was reviewed and adapted by the team, never pasted blindly. |

## Composition and integration consequence

Reuse choices reinforce the architecture rather than weaken it: MinIO and
MailHog sit behind narrow ports, PostgreSQL remains schema-per-service, and
Redis carries events instead of direct service calls. The only intentional
cross-schema read is the `report_reader` grant for reports; it is documented in
`db/init.sql` and the interface table rather than hidden in code.

