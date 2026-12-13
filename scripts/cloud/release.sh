#!/usr/bin/env bash
set -euo pipefail
node scripts/cloud/target.mjs
: "${PGHOST:?}" "${PGUSER:?}" "${PGPASSWORD:?}"
[[ "$GITHUB_REF" == refs/heads/main && "$SUPABASE_PUBLISHABLE_KEY" == sb_publishable_* ]]
# Impede que OpenNext empacote dotenv do laboratório. O build vem do checkout limpo.
if find . -maxdepth 1 -name '.env*' ! -name '.env.example' | grep -q . || grep -Eq 'SUPABASE_|SERVICE_ROLE|JWT_SECRET|127\.0\.0\.1:56421' .open-next/cloudflare/next-env.mjs; then exit 1; fi
# Gera configuração com domínio específico do ambiente, mantida no diretório raiz para resolver caminhos.
node --input-type=module <<'JS'
import fs from "node:fs";
const cfg=JSON.parse(fs.readFileSync("wrangler.jsonc","utf8"));
const e=process.env, target=cfg.env[e.VIVACE_ENV];
target.routes=[{pattern:new URL(e.APP_ORIGIN).hostname,custom_domain:true}];
Object.assign(target.vars,{APP_ORIGIN:e.APP_ORIGIN,SUPABASE_PROJECT_REF:e.SUPABASE_PROJECT_REF,
  SUPABASE_URL:"https://"+e.SUPABASE_PROJECT_REF+".supabase.co",SUPABASE_PUBLISHABLE_KEY:e.SUPABASE_PUBLISHABLE_KEY});
fs.writeFileSync(".deploy-config.json",JSON.stringify(cfg));
JS
# O comando requer a URL explícita pois o checkout nunca é vinculado ao Supabase.
db_url=$(node --input-type=module -e 'const e=process.env,u=new URL("postgresql://"+e.PGHOST+":5432/postgres");u.username=e.PGUSER;u.password=e.PGPASSWORD;u.searchParams.set("sslmode","verify-full");u.searchParams.set("sslrootcert",e.PGSSLROOTCERT);process.stdout.write(u.href)')
echo "::add-mask::$db_url"
npx --no-install supabase db push --db-url "$db_url" --dry-run
npx --no-install supabase db push --db-url "$db_url" --yes
npx --no-install wrangler deploy --config .deploy-config.json --env "$VIVACE_ENV"
curl --fail --silent --show-error --retry 4 "$APP_ORIGIN/acesso" -o /dev/null
