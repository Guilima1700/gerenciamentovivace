import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { localDocker } from "../../scripts/local-docker.mjs";
import { recoverEncryptedDump } from "./encrypted-dump.mjs";
localDocker();
const id = randomUUID().replaceAll("-", "");
const target = "vivace_restore_" + id;
const archive = "/tmp/" + target + ".dump";
function run(tool, args) {
  return execFileSync(
    "docker",
    [
      "compose",
      "-f",
      "compose.yaml",
      "-p",
      "vivace-fundacao",
      "--env-file",
      ".local/stack.env",
      "exec",
      "-T",
      "db",
      tool,
      ...args,
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] },
  );
}
run("createdb", ["-U", "postgres", "-T", "template0", target]);
try {
  run("pg_dump", ["-U", "postgres", "-Fc", "-f", archive, "postgres"]);
  if (process.argv.includes("--encrypted")) await recoverEncryptedDump(archive);
  run("pg_restore", [
    "-U",
    "postgres",
    "--exit-on-error",
    "--single-transaction",
    "-d",
    target,
    archive,
  ]);
  const result = run("psql", [
    "-XAt",
    "-U",
    "postgres",
    "-d",
    target,
    "-c",
    `select
    (select count(*)=1 from public.company) and
    (select count(*)>=8 from public.profiles p join auth.users u on u.id=p.id) and
    (select count(*)>=1 from public.audit_events) and
    (select relrowsecurity from pg_class where oid='public.profiles'::regclass) and
    not has_table_privilege('authenticated','private.custody_events','INSERT') and
    not has_function_privilege('authenticated','private.next_catalog_photo()','EXECUTE') and
    (select count(*)=0 from public.catalog_hashes(gen_random_uuid()))`,
  ]);
  if (result.trim() !== "t")
    throw new Error("Validação da base restaurada falhou.");
  console.log(
    "Restauração PostgreSQL confirmada em banco isolado com Auth, auditoria e controles de acesso.",
  );
} finally {
  run("rm", ["-f", archive]);
  run("dropdb", ["-U", "postgres", target]);
}
