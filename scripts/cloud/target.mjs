// Executado antes de conceder acesso ao banco, publicar ou copiar objetos.
const e = process.env;
const stage = e.VIVACE_ENV;
const ref = e.SUPABASE_PROJECT_REF;
if (
  !["staging", "production"].includes(stage) ||
  !/^[a-z0-9]{20}$/.test(ref || "") ||
  !/^[a-z0-9]{20}$/.test(e.OTHER_PROJECT_REF || "") ||
  ref === e.OTHER_PROJECT_REF ||
  !/^[a-f0-9]{32}$/.test(e.CLOUDFLARE_ACCOUNT_ID || "") ||
  !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(e.APP_ORIGIN || "") ||
  !e.OTHER_APP_ORIGIN ||
  e.APP_ORIGIN === e.OTHER_APP_ORIGIN
)
  throw new Error("Identidade do ambiente de nuvem inválida.");
if (
  e.MEDIA_ENDPOINT &&
  e.MEDIA_ENDPOINT !==
    `https://${e.CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`
)
  throw new Error("Endpoint R2 divergente.");
if (
  e.RESTIC_REPOSITORY &&
  (!/^s3:https:\/\/s3\.[a-z0-9-]+\.backblazeb2\.com\/[a-z0-9-]+\/(production|staging)$/.test(
    e.RESTIC_REPOSITORY,
  ) ||
    !e.RESTIC_REPOSITORY.endsWith("/" + stage))
)
  throw new Error("Cofre de backup incompatível.");
if (e.PGHOST) {
  const direct = e.PGHOST === `db.${ref}.supabase.co`;
  const pool =
    /^[a-z0-9-]+\.pooler\.supabase\.com$/.test(e.PGHOST) &&
    e.PGUSER?.endsWith("." + ref);
  if (
    (!direct && !pool) ||
    e.PGPORT !== "5432" ||
    e.PGDATABASE !== "postgres" ||
    e.PGSSLMODE !== "verify-full"
  )
    throw new Error("Destino PostgreSQL incompatível.");
}
