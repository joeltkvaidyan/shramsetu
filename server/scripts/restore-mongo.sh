#!/usr/bin/env bash
# Restore a ShramSetu backup produced by backup-mongo.sh.
#
# Usage:
#   MONGODB_URI='mongodb://…' ./server/scripts/restore-mongo.sh /path/to/archive.gz
#
# --drop replaces the collections present in the archive. This is destructive by
# design and asks for the word RESTORE unless --yes is passed.
set -euo pipefail

: "${MONGODB_URI:?MONGODB_URI must be set}"
ARCHIVE="${1:-}"
if [ -z "$ARCHIVE" ] || [ ! -f "$ARCHIVE" ]; then
  echo "Usage: MONGODB_URI=… $0 /path/to/shramsetu-YYYY….archive.gz [--yes]" >&2
  exit 2
fi

if [ -f "$ARCHIVE.sha256" ] && command -v sha256sum >/dev/null 2>&1; then
  (cd "$(dirname "$ARCHIVE")" && sha256sum -c "$(basename "$ARCHIVE").sha256")
fi

if [ "${2:-}" != "--yes" ]; then
  echo "This will DROP and replace collections in:"
  echo "  $MONGODB_URI"
  printf 'Type RESTORE to continue: '
  read -r answer
  [ "$answer" = "RESTORE" ] || { echo "Aborted."; exit 1; }
fi

command -v mongorestore >/dev/null 2>&1 || {
  echo "mongorestore not found. Install MongoDB Database Tools first." >&2
  exit 2
}

mongorestore --uri="$MONGODB_URI" --archive="$ARCHIVE" --gzip --drop
echo "Restore complete. Run the app's smoke checks before sending traffic to it."
