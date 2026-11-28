#!/usr/bin/env bash
# Backs up the Nova database to a custom-format dump, checks it can be read, and writes a checksum.
# Optional upload: set BACKUP_S3_URI (e.g. s3://nova-backups/daily/) and R2_ENDPOINT (Cloudflare R2 S3 endpoint).
set -euo pipefail

: "${DATABASE_URL:?DATABASE_URL is required}"
OUT_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$OUT_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
FILE="$OUT_DIR/nova-$STAMP.dump"

pg_dump --format=custom --no-owner --no-privileges --file "$FILE" "$DATABASE_URL"
# A dump that cannot be listed is not a backup. Fail here, not on the day of a restore.
pg_restore --list "$FILE" > /dev/null
sha256sum "$FILE" > "$FILE.sha256"
echo "backup written: $FILE"

if [ -n "${BACKUP_S3_URI:-}" ]; then
  : "${R2_ENDPOINT:?R2_ENDPOINT is required for upload}"
  aws s3 cp "$FILE" "$BACKUP_S3_URI" --endpoint-url "$R2_ENDPOINT"
  aws s3 cp "$FILE.sha256" "$BACKUP_S3_URI.sha256" --endpoint-url "$R2_ENDPOINT"
  echo "uploaded to $BACKUP_S3_URI"
fi
