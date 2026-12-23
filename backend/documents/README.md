# @uniflow/documents

Supporting-document storage for student applications. Validates file size (1 byte–5 MB), extension, declared MIME type, and magic bytes (`%PDF-`, `FF D8 FF`, PNG signature), prevents duplicates via SHA-256 keys, and stores files behind `DocumentStorage` (**MinIO** locally or **Supabase Storage** in production).

## Endpoints

All routes are served under `/api/documents` behind the gateway and require a Bearer token.

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/documents` | `student` | `201` uploaded (`applicationId`, `docType`, `file`); `400` invalid; `403` foreign app; `409` duplicate |
| `GET` | `/api/documents?applicationId=` | owner, `registrar`, or `admin` | `200` metadata list |
| `GET` | `/api/documents/:id` | owner, `registrar`, or `admin` | `200` stream with `Content-Disposition: attachment` |
| `DELETE` | `/api/documents/:id` | owner (`student`) | `204` deleted from storage and DB |
| `GET` | `/healthz` | none | `200 { service: "documents", status: "ok" }` |

## Storage Providers (`src/storage.ts`)

| `STORAGE_PROVIDER` | Implementation | Typical Environment |
|---|---|---|
| `minio` | `MinioDocumentStorage` (S3-compatible) | Local Docker Compose (`minio:9000`) |
| `supabase` | `SupabaseDocumentStorage` (REST API, free tier) | Render + Supabase Storage (`documents` bucket) |

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `DB_SSL` | auto | Enable TLS (`true` on Render/Neon) |
| `JWT_SECRET` | required in production | Token verification |
| `STORAGE_PROVIDER` | `supabase` if `SUPABASE_URL` set, else `minio` | Select storage backend |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET`, `MINIO_BUCKET` | local MinIO defaults | MinIO configuration |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_STORAGE_BUCKET` | `documents` bucket | Supabase Storage configuration |
| `CORS_ORIGIN` | `*` in Docker | Allowed browser origins |
| `PORT` | `3003` | HTTP port |

## Tests

From `student-registration/`:
```bash
npm test -w @uniflow/documents
```
