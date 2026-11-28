#!/usr/bin/env bash
# Restores a dump into a database. Refuses to run unless the checksum matches and CONFIRM_RESTORE=yes is set,
# so a restore is never started by accident.
set -euo pipefail

DUMP="${1:?usage: restore-db.sh <dump-file> (set TARGET_DATABASE_URL and CONFIRM_RESTORE=yes)}"
: "${TARGET_DATABASE_URL:?TARGET_DATABASE_URL is required}"
[ "${CONFIRM_RESTORE:-}" = "yes" ] || { echo "Refusing to restore: set CONFIRM_RESTORE=yes to confirm the target is correct." >&2; exit 1; }
[ -f "$DUMP.sha256" ] || { echo "Missing checksum file $DUMP.sha256" >&2; exit 1; }

sha256sum --check --status "$DUMP.sha256" || { echo "Checksum does not match. Do not restore this file." >&2; exit 1; }
pg_restore --list "$DUMP" > /dev/null
pg_restore --clean --if-exists --no-owner --no-privileges --dbname "$TARGET_DATABASE_URL" "$DUMP"
echo "restore finished. Run the health check and the critical journey checks before reopening traffic."
