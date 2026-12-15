import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { localDocker } from "../../scripts/local-docker.mjs";
localDocker();

// A fresh database in this project's local Compose service. Copy schema only.
const database = "vivace_test_" + randomUUID().replaceAll("-", "");
const compose = [
  "compose",
  "-f", "compose.yaml", "-p", "vivace-fundacao",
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
  const suites = [
    "concurrency",
    "stock",
    "stock-approval",
    "media",
    "pagination",
    "service",
    "delivery",
  ];
  sql(
    suites
      .map((name) => readFileSync("tests/integration/" + name + ".sql", "utf8"))
      .join("\n"),
  );
  console.log(
    "PostgreSQL validado: dez disputas concorrentes, quinze movimentos patrimoniais e ciclos de manutenção e entrega.",
  );
  if (process.argv.includes("--load")) {
    sql(readFileSync("tests/integration/load-fixture.sql", "utf8"));
    console.log(
      run(
        "pgbench",
        [
          "-n",
          "-U",
          "postgres",
          "-c",
          "8",
          "-j",
          "4",
          "-T",
          "20",
          "-f",
          "/dev/stdin",
          database,
        ],
        readFileSync("tests/integration/load.pgbench", "utf8"),
      ),
    );
  }
} finally {
  run("dropdb", ["-U", "postgres", database]);
}
