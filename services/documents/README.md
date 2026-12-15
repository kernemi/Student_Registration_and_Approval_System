# @uniflow/documents

Supporting-document storage for student applications. A student uploads a PDF,
JPG or PNG; the service validates the declared type against the extension and
the actual magic bytes, stores the bytes in MinIO, and records metadata in
`applications.documents`. Only the owning student and a registrar can list or
stream a file.

## Endpoints

All routes are served under `/api/documents` behind the gateway and require a
Bearer token.

| Method | Path | Auth | Result |
|---|---|---|---|
| `POST` | `/api/documents` | student | `201` uploaded; `400` invalid file/body; `403` foreign application; `409` duplicate |
| `GET` | `/api/documents?applicationId=` | owner or registrar | `200` metadata list |
| `GET` | `/api/documents/:id` | owner or registrar | `200` streams the file with `Content-Disposition: attachment`; `403` another student; `404` unknown/missing object |
| `DELETE` | `/api/documents/:id` | owner (student) | `204` removed from MinIO and the database; `403` another student |
| `GET` | `/healthz` | none | `200 { service: "documents", status: "ok" }` |

Uploads are multipart form data with three fields: `applicationId` (UUID),
`docType` (`transcript` \| `id_card` \| `other`), and `file`.

Errors use the shared contract: `{ error: { code, message, details? } }`.
Implemented codes: `FILE_REQUIRED`, `EMPTY_FILE`, `FILE_TOO_LARGE`,
`UNSUPPORTED_FILE_TYPE`, `DUPLICATE_DOCUMENT`, `VALIDATION_ERROR`, `FORBIDDEN`,
`NOT_FOUND`.

## Validation (Property 7)

`src/documentValidation.ts` is pure and runs before anything is written:

- size must be in `1 .. 5 MB` (5,242,880 bytes);
- the extension and the declared MIME type must both be one of PDF/JPG/PNG and
  must identify the same type;
- the first bytes must match that type's signature (`%PDF-`, `FF D8 FF`, or the
  8-byte PNG signature).

Any rejection returns `400` and stores **nothing** — no object, no row.
Renaming a file or lying about its MIME type does not pass. The portal applies
the same extension/size checks inline for fast feedback; the server is the
authority.

## Storage layout and duplicates

Bytes live in the `documents` bucket under
`documents/<applicationId>/<sha256>.<type>`. Because the key includes the
content hash, re-uploading identical bytes to the same application produces the
same key and is rejected as `409 DUPLICATE_DOCUMENT` by the unique constraint.
The upload flow is: validate → authorize the application owner → put object →
insert row; if the insert fails for a non-duplicate reason the object is
removed again.

`DocumentStorage` (`src/storage.ts`) is a small interface with a
`MinioDocumentStorage` implementation and an in-memory double for tests, so the
API tests never need a live MinIO.

## Environment

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | `postgres://postgres:postgres@localhost:5432/uniflow` | PostgreSQL |
| `JWT_SECRET` | dev-only value; required when `NODE_ENV=production` | token verification |
| `PORT` | `3003` | HTTP port |
| `S3_ENDPOINT` | `http://localhost:9000` | MinIO endpoint (`host:port` also accepted) |
| `S3_ACCESS_KEY` | `MINIO_ROOT_USER` or `minioadmin` | MinIO access key |
| `S3_SECRET` | `MINIO_ROOT_PASSWORD` or `minioadmin` | MinIO secret |
| `MINIO_BUCKET` | `documents` | bucket name |

The service creates the bucket on startup if it does not exist.

## Local development

```bash
# from the repo root
docker compose up -d postgres minio
npm run dev -w @uniflow/documents
```

In the full stack the gateway routes `/api/documents` to this service:

```bash
docker compose up -d postgres minio documents gateway
```

The `minio-seed` one-shot container (`scripts/seed-minio.sh`) uploads the
placeholder objects referenced by `database/seed.sql`, so the seeded
applications have downloadable documents in a fresh stack.

> **MinIO image:** the upstream `minio/minio` Docker Hub repository is not
> reachable from this environment, so compose pins
> `elestio/minio@sha256:25348a…`, a repack of the same MinIO server release. The
> S3 API, console and `mc` healthcheck are unchanged.

## Demo curls

```bash
BASE=http://localhost:8080
TOKEN=$(curl -s -X POST $BASE/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"student1@example.com","password":"password123"}' | jq -r .token)

# upload (application aaaa…-0001 belongs to student1 in the seed)
curl -s -X POST $BASE/api/documents \
  -H "Authorization: Bearer $TOKEN" \
  -F applicationId=aaaaaaaa-0000-4000-8000-000000000001 \
  -F docType=transcript \
  -F file=@transcript.pdf

# list, download, delete
curl -s "$BASE/api/documents?applicationId=aaaaaaaa-0000-4000-8000-000000000001" \
  -H "Authorization: Bearer $TOKEN"
curl -s -OJ "$BASE/api/documents/<document-id>" -H "Authorization: Bearer $TOKEN"
curl -s -X DELETE "$BASE/api/documents/<document-id>" -H "Authorization: Bearer $TOKEN"
```

## Tests

```bash
npm test -w @uniflow/documents
```

- `tests/documentValidation.test.ts` — unit cases for each rejection path and
  the three accepted signatures.
- `tests/documents.api.test.ts` — Supertest with an in-memory repository and
  storage: `201` upload, `400` oversize/bad type/empty, `409` duplicate, `200`
  list and stream for owner and registrar, `403` for another student, `403` for
  a foreign application, `404` for an unknown document, `204` delete, and
  **Property 7** (random buffers with invalid signatures and unsupported
  declarations never create an object or a row).
- `tests/health.test.ts` — health payload.

