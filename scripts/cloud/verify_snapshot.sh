#!/usr/bin/env bash
set -euo pipefail
umask 077
node scripts/cloud/target.mjs
dir=$(mktemp -d)
container=''
cleanup() {
  if [[ -n "$container" ]]; then docker rm -f "$container" >/dev/null; fi
  rm -rf -- "$dir"
}
trap cleanup EXIT
restic restore latest --host "vivace-$VIVACE_ENV" --tag "$VIVACE_ENV" --target "$dir"
(cd "$dir" && sha256sum --quiet -c SHA256SUMS)
container=$(docker run -d --network none -e POSTGRES_PASSWORD="$(openssl rand -hex 24)" postgres:17)
for _ in {1..60}; do
  if docker exec "$container" pg_isready -h 127.0.0.1 -U postgres >/dev/null; then break; fi
  sleep 1
done
sql() { docker exec -i "$container" psql -qXAt -U postgres -v ON_ERROR_STOP=1 "$@"; }
sql < "$dir/config/restore-roles.sql"
sql < "$dir/config/restore-extensions.sql"
docker exec -i "$container" pg_restore -U postgres --no-owner --exit-on-error --single-transaction -d postgres < "$dir/database.dump"
sql < scripts/cloud/check_restore.sql
evidence="select object_key,sha256 from private.evidence where purged_at is null"
if [[ "$(sql -c "select to_regclass('private.service_files') is not null")" == t ]]; then
  sql -c "do \$\$ begin if exists(select 1 from private.service_files f join private.evidence e using(id) where (f.payload is not null and encode(sha256(f.payload),'hex')<>e.sha256) or (e.purged_at is not null and f.payload is not null) or (e.purged_at is null and f.payload is null and f.archived_at is null)) then raise exception 'Evidência restaurada inconsistente'; end if; end \$\$"
  evidence="select e.object_key,e.sha256 from private.evidence e left join private.service_files f using(id) where e.purged_at is null and f.payload is null"
fi
sql -c "select 'catalogo/'||sha256||'.jpg',sha256 from private.catalog_media union $evidence" -F $'\t' > "$dir/objects.tsv"
python3 scripts/cloud/check_objects.py "$dir"
echo '{"event":"snapshot_restored_and_verified"}'
