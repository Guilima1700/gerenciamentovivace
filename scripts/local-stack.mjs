import { spawnSync } from "node:child_process";
import { randomBytes, createHmac, createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { localDocker } from "./local-docker.mjs";

export const url = "http://127.0.0.1:56421";
const secretsFile = ".local/stack.env";
const random = () => randomBytes(32).toString("hex");
function compose(args, input) {
  const result = spawnSync(
    "docker",
    ["compose", "-f", "compose.yaml", "-p", "vivace-fundacao", "--env-file", secretsFile, ...args],
    { input, encoding: "utf8", maxBuffer: 4 * 1024 * 1024 },
  );
  if (result.status !== 0) {
    const message = (result.stderr || "")
      .split(/\r?\n/)
      .filter((line) => !/(password|secret|postgres:\/\/|eyJ)/i.test(line))
      .slice(-6)
      .join("\n");
    throw new Error("Docker Compose: " + message);
  }
  return result.stdout;
}
function key(role, secret) {
  const encode = (data) =>
    Buffer.from(JSON.stringify(data)).toString("base64url");
  const body =
    encode({ alg: "HS256", typ: "JWT" }) +
    "." +
    encode({
      role,
      iss: "supabase",
      iat: Math.floor(Date.now() / 1000),
      exp: 4102444800,
    });
  return (
    body + "." + createHmac("sha256", secret).update(body).digest("base64url")
  );
}
export async function startStack() {
  localDocker();
  await mkdir(".local", { recursive: true });
  if (!existsSync(secretsFile)) {
    const jwt = random();
    await writeFile(
      secretsFile,
      [
        "DB_PASSWORD=" + random(),
        "AUTH_PASSWORD=" + random(),
        "REST_PASSWORD=" + random(),
        "JWT_SECRET=" + jwt,
        "ANON_KEY=" + key("anon", jwt),
        "SERVICE_ROLE_KEY=" + key("service_role", jwt),
      ].join("\n") + "\n",
      { mode: 0o600, flag: "wx" },
    );
  }
  const env = Object.fromEntries(
    (await readFile(secretsFile, "utf8"))
      .trim()
      .split(/\r?\n/)
      .map((line) => line.split("=")),
  );
  compose(["up", "-d", "--wait", "--wait-timeout", "120"]);
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try {
      ready = (await fetch(url + "/auth/v1/health")).ok;
    } catch {}
    if (ready) break;
    await delay(1000);
  }
  if (!ready) throw new Error("Auth local não ficou pronto.");
  const psql = (sql) =>
    compose(
      [
        "exec",
        "-T",
        "db",
        "psql",
        "-X",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      sql,
    );
  psql(
    "create or replace function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;",
  );
  psql(
    "create schema if not exists supabase_migrations; create table if not exists supabase_migrations.local_versions(name text primary key, sha256 text not null);",
  );
  for (const file of (await readdir("supabase/migrations")).sort()) {
    if (!/^\d+_[a-z_]+\.sql$/.test(file))
      throw new Error("Nome de migration inválido.");
    const sql = (await readFile("supabase/migrations/" + file, "utf8")).replace(
      /\r\n/g,
      "\n",
    );
    const digest = createHash("sha256").update(sql).digest("hex");
    psql(`begin;
    select pg_advisory_xact_lock(628451321);
    do $$ begin if exists(select 1 from supabase_migrations.local_versions where name='${file}' and sha256<>'${digest}') then raise exception 'Migration aplicada mudou'; end if; end $$;
    select not exists(select 1 from supabase_migrations.local_versions where name='${file}') as pending \\gset
    \\if :pending
    ${sql}
    insert into supabase_migrations.local_versions values ('${file}','${digest}');
    \\endif
    commit;`);
  }
  psql(await readFile("supabase/seed.sql", "utf8"));
  psql("notify pgrst,'reload schema';");
  for (let i = 0; i < 30; i++) {
    const res = await fetch(url + "/rest/v1/profiles?select=id&limit=0", {
      headers: { Authorization: "Bearer " + env.SERVICE_ROLE_KEY },
    });
    if (res.ok) return env;
    await delay(300);
  }
  throw new Error("PostgREST não carregou as migrations.");
}
