#!/bin/sh
# Creates the MinIO objects referenced by the synthetic document rows in
# database/seed.sql. The database is seeded only once (empty Postgres volume),
# so this one-shot container is idempotent: it overwrites the same keys with
# equally sized placeholder files on every start.
#
# Keys and sizes MUST stay in sync with database/seed.sql:
#   documents/a2/transcript.pdf  1024  pdf
#   documents/a2/id-card.jpg     2048  jpg
#   documents/a8/transcript.pdf  4096  pdf
#   documents/a9/id-card.png     8192  png
set -eu

ALIAS=local
ENDPOINT=http://minio:9000
BUCKET=documents
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

mc alias set "$ALIAS" "$ENDPOINT" "$MINIO_ROOT_USER" "$MINIO_ROOT_PASSWORD" >/dev/null
mc mb --ignore-existing "$ALIAS/$BUCKET" >/dev/null

zeros() {
  dd if=/dev/zero of="$1" bs=1 count="$2" 2>/dev/null
}

pdf() {
  zeros "$1" "$2"
  printf '%%PDF-1.7\n' | dd of="$1" conv=notrunc 2>/dev/null
}

jpg() {
  zeros "$1" "$2"
  printf '\377\330\377\340' | dd of="$1" conv=notrunc 2>/dev/null
}

png() {
  zeros "$1" "$2"
  printf '\211PNG\r\n\032\n' | dd of="$1" conv=notrunc 2>/dev/null
}

pdf "$WORK/transcript.pdf" 1024
jpg "$WORK/id-card.jpg" 2048
pdf "$WORK/transcript-a8.pdf" 4096
png "$WORK/id-card-a9.png" 8192

mc cp --attr "Content-Type=application/pdf" "$WORK/transcript.pdf" "$ALIAS/$BUCKET/documents/a2/transcript.pdf" >/dev/null
mc cp --attr "Content-Type=image/jpeg" "$WORK/id-card.jpg" "$ALIAS/$BUCKET/documents/a2/id-card.jpg" >/dev/null
mc cp --attr "Content-Type=application/pdf" "$WORK/transcript-a8.pdf" "$ALIAS/$BUCKET/documents/a8/transcript.pdf" >/dev/null
mc cp --attr "Content-Type=image/png" "$WORK/id-card-a9.png" "$ALIAS/$BUCKET/documents/a9/id-card.png" >/dev/null

echo "[minio-seed] seeded 4 document objects in bucket '$BUCKET'"
