#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 1 ]]; then
  echo 'Usage: bash app/scripts/backup-db.sh <existing-backup-directory>' >&2
  exit 2
fi

repo_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd)"
backup_dir="$1"
if [[ ! -d "$backup_dir" ]]; then
  echo 'Backup directory must already exist; refusing to create an unexpected path' >&2
  exit 2
fi

umask 077
timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
target="$backup_dir/social-schema-$timestamp.dump"
if [[ -e "$target" ]]; then
  echo 'Target already exists; refusing overwrite' >&2
  exit 2
fi
part="$(mktemp "$backup_dir/.social-schema-$timestamp.XXXXXX.part")"
trap 'rm -f -- "$part"' EXIT

compose=(docker compose --env-file "$repo_dir/.env" -f "$repo_dir/docker-compose.yml")
"${compose[@]}" exec -T postgres pg_dump -U social -d social -Fc -n social > "$part"
"${compose[@]}" exec -T postgres pg_restore --list < "$part" > /dev/null
ln -- "$part" "$target"
rm -f -- "$part"
trap - EXIT
echo "Saved app schema backup: $target"
