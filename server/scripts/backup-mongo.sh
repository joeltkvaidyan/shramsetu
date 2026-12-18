#!/usr/bin/env bash
# Nightly MongoDB backup with a checksum and a retention window.
#
# Usage:
#   MONGODB_URI='mongodb://user:pass@host:27017/shramsetu?authSource=admin' \
#     BACKUP_DIR=/var/backups/shramsetu ./server/scripts/backup-mongo.sh
#
# What this is: a compressed mongodump archive plus its sha256, pruned after
# BACKUP_RETENTION_DAYS. What this is NOT: off-site storage. A backup that lives
# only on the same disk as the database is not a backup — copy BACKUP_DIR to a
# different machine or bucket, and restore it once to prove it works
# (scripts/restore-mongo.sh).
set -euo pipefail

: "${MONGODB_URI:?MONGODB_URI must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"

command -v mongodump >/dev/null 2>&1 || {
  echo "mongodump not found. Install MongoDB Database Tools first." >&2
  exit 2
}

mkdir -p "$BACKUP_DIR"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
out="$BACKUP_DIR/shramsetu-$stamp.archive.gz"

# --archive streams every collection into one file; --gzip compresses it.
mongodump --uri="$MONGODB_URI" --archive="$out" --gzip

# Record the checksum next to the archive so a restore can prove integrity.
if command -v sha256sum >/dev/null 2>&1; then
  sha256sum "$out" > "$out.sha256"
else
  shasum -a 256 "$out" > "$out.sha256"
fi

# Prune only our own archives, only when they are older than the window.
find "$BACKUP_DIR" -maxdepth 1 -name 'shramsetu-*.archive.gz*' -mtime "+$RETENTION_DAYS" -delete

echo "Backup written: $out"
echo "Remember: copy it off this machine, and restore it somewhere before you need it."
