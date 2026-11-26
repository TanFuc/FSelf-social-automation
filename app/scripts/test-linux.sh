#!/usr/bin/env bash
set -euo pipefail

app_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$app_dir"
if [[ ! -d dist/tests/integration ]]; then
  echo 'Compile tests first with corepack pnpm build on Windows' >&2
  exit 2
fi

suffix="$$"
network="social-hub-test-$suffix"
pg_container="social-hub-pg-test-$suffix"
backup_file="$(mktemp /tmp/social-hub-restore-XXXXXX.dump)"
cleanup() {
  docker stop "$pg_container" >/dev/null 2>&1 || true
  docker network rm "$network" >/dev/null 2>&1 || true
  rm -f -- "$backup_file"
}
trap cleanup EXIT

docker network create "$network" >/dev/null
docker run --rm -d --name "$pg_container" --network "$network" \
  -e POSTGRES_USER=social -e POSTGRES_PASSWORD=test-only-password -e POSTGRES_DB=social \
  postgres@sha256:721873c34ceb9f8d8fc265984940dc982404c105f19ad51be9fdc5970a6080ea >/dev/null
for i in $(seq 1 30); do
  if docker exec "$pg_container" pg_isready -U social -d social >/dev/null 2>&1; then break; fi
  if [[ "$i" -eq 30 ]]; then echo 'Isolated PostgreSQL did not become ready' >&2; exit 1; fi
  sleep 1
done

docker build -q -t social-automation-service:local . >/dev/null
test_url="postgres://social:test-only-password@$pg_container:5432/social"
docker run --rm --network "$network" \
  -e DATABASE_URL="$test_url" -e TEST_DATABASE_URL="$test_url" \
  -v "$app_dir/dist/tests:/app/dist/tests:ro" \
  social-automation-service:local sh -c \
  'node dist/scripts/migrate.js && node --test --test-concurrency=1 dist/tests/integration/*.test.js'

docker exec "$pg_container" pg_dump -U social -d social -Fc -n social > "$backup_file"
docker exec -i "$pg_container" pg_restore --list < "$backup_file" > /dev/null
docker exec "$pg_container" createdb -U social social_restore
docker exec -i "$pg_container" pg_restore -e -U social -d social_restore < "$backup_file"
for table in schema_migrations batches assets quota_reservations workflow_error_events; do
  source_count="$(docker exec "$pg_container" psql -U social -d social -At -c "SELECT count(*) FROM social.$table")"
  restored_count="$(docker exec "$pg_container" psql -U social -d social_restore -At -c "SELECT count(*) FROM social.$table")"
  if [[ "$source_count" != "$restored_count" ]]; then
    echo "Restore row count mismatch for $table" >&2
    exit 1
  fi
done
echo 'Isolated schema backup/restore PASS: five table counts match'
