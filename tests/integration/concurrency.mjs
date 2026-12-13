import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

// A fresh database in this project's local Compose service. Copy schema only.
const database = "vivace_test_" + randomUUID().replaceAll("-", "");
const compose = [
  "compose",
  "--env-file",
  ".local/stack.env",
  "exec",
  "-T",
  "db",
];
function run(command, args, input) {
  return execFileSync("docker", [...compose, command, ...args], {
    input,
    encoding: "utf8",
    maxBuffer: 16 * 1024 * 1024,
    stdio: ["pipe", "pipe", "inherit"],
  });
}
function sql(input) {
  return run(
    "psql",
    ["-X", "-q", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", database],
    input,
  );
}
run("createdb", ["-U", "postgres", "-T", "template0", database]);
try {
  sql(
    run("pg_dump", [
      "-U",
      "postgres",
      "-d",
      "postgres",
      "--schema-only",
      "--schema=auth",
    ]),
  );
  for (const name of readdirSync("supabase/migrations").sort()) {
    sql(readFileSync("supabase/migrations/" + name, "utf8"));
  }
  const suites = ["concurrency", "stock", "stock-approval"];
  sql(
    suites
      .map((name) => readFileSync("tests/integration/" + name + ".sql", "utf8"))
      .join("\n"),
  );
  console.log(
    "PostgreSQL validado: seis disputas concorrentes, quinze movimentos, aprovações e conferência patrimonial.",
  );
} finally {
  run("dropdb", ["-U", "postgres", database]);
}
