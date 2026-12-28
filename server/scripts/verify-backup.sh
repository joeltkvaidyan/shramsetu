#!/usr/bin/env bash
# Check that a MongoDB backup archive is intact.
#
# Usage:
#   ./server/scripts/verify-backup.sh ./backups/shramsetu-20261228T000000Z.archive.gz
#
# Checks the gzip stream and, when a .sha256 file from backup-mongo.sh sits next
# to the archive, the checksum. This proves the file was not cut short or
# changed. It does NOT prove the restore works — run restore-mongo.sh on a test
# database to prove that.
set -euo pipefail

archive="${1:?Usage: verify-backup.sh <archive.archive.gz>}"
[ -f "$archive" ] || { echo "Archive not found: $archive" >&2; exit 2; }

gzip -t "$archive"
echo "[backup] gzip stream OK: $archive"

checksum_file="$archive.sha256"
if [ -f "$checksum_file" ]; then
  # The checksum file stores the archive's basename, so check from its folder.
  dir="$(cd "$(dirname "$archive")" && pwd)"
  base="$(basename "$archive")"
  if command -v sha256sum >/dev/null 2>&1; then
    (cd "$dir" && sha256sum -c "$base.sha256")
  else
    (cd "$dir" && shasum -a 256 -c "$base.sha256")
  fi
  echo "[backup] checksum OK"
else
  echo "[backup] no checksum file next to the archive (skipping checksum)"
fi
