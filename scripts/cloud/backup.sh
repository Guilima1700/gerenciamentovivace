#!/usr/bin/env bash
set -euo pipefail
umask 077
node scripts/cloud/target.mjs
: "${PGHOST:?}" "${PGPASSWORD:?}" "${RESTIC_REPOSITORY:?}" "${RESTIC_PASSWORD:?}" "${MEDIA_ENDPOINT:?}"
[[ "$MEDIA_BUCKET" == "vivace-$VIVACE_ENV-privado" ]]
dir=$(mktemp -d)
trap 'rm -rf -- "$dir"' EXIT
mkdir -p "$dir/config" "$dir/media"
pg_client() {
  docker run --rm -i -e PGHOST -e PGPORT -e PGDATABASE -e PGUSER -e PGPASSWORD -e PGSSLMODE \
    -e PGSSLROOTCERT=/cert/root.crt -v "$PGSSLROOTCERT:/cert/root.crt:ro" postgres:17 "$@"
}
# PG17 do servidor, snapshot consistente de identidade, negócio e recibos.
pg_client pg_dump -Fc --schema=public --schema=private --schema=auth --schema=supabase_migrations > "$dir/database.dump"
pg_client psql -XAt -v ON_ERROR_STOP=1 -c "select format('create role %I nologin;',rolname) from pg_roles where rolname <> 'postgres' and rolname !~ '^pg_'" > "$dir/config/restore-roles.sql"
pg_client psql -XAt -v ON_ERROR_STOP=1 -c "select format('create schema if not exists %I; create extension if not exists %I with schema %I;',n.nspname,e.extname,n.nspname) from pg_extension e join pg_namespace n on n.oid=e.extnamespace where n.nspname='extensions' and e.extname in ('pgcrypto','uuid-ossp','citext')" > "$dir/config/restore-extensions.sql"
node -e 'const e=process.env; console.log(JSON.stringify({stage:e.VIVACE_ENV,origin:e.APP_ORIGIN,project:e.SUPABASE_PROJECT_REF,bucket:e.MEDIA_BUCKET}))' > "$dir/config/identity.json"
git archive HEAD -- wrangler.jsonc supabase/migrations supabase/templates scripts/cloud .github/workflows | tar -x -C "$dir/config"
git rev-parse HEAD > "$dir/config/revision"
# As credenciais da origem só existem neste processo filho. O repositório restic usa credenciais independentes.
AWS_ACCESS_KEY_ID="$MEDIA_KEY" AWS_SECRET_ACCESS_KEY="$MEDIA_SECRET" AWS_DEFAULT_REGION=auto \
  aws --endpoint-url "$MEDIA_ENDPOINT" s3 cp "s3://$MEDIA_BUCKET/" "$dir/media/" --recursive --only-show-errors
(cd "$dir" && find database.dump config media -type f -print0 | sort -z | xargs -0 sha256sum > SHA256SUMS && \
 restic backup --host "vivace-$VIVACE_ENV" --tag "$VIVACE_ENV" .)
restic check --read-data-subset=5%
curl -fs --retry 2 "$BACKUP_SUCCESS_URL" -o /dev/null
