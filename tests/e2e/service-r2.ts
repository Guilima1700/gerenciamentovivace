import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";
// Esta verificação só recebe a fotografia sintética criada pelo próprio cenário workerd.
export function archiveEmulated(id: string) {
  if (!z.uuid().safeParse(id).success)
    throw new Error("Identificador de teste inválido.");
  execFileSync(process.execPath, [
    "--input-type=module",
    "-e",
    "import {localDocker} from './scripts/local-docker.mjs';localDocker()",
  ]);
  const sql = (query: string) =>
    execFileSync(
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
        "psql",
        "-XAtq",
        "-v",
        "ON_ERROR_STOP=1",
        "-U",
        "postgres",
      ],
      { input: query, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
    );
  const row = JSON.parse(
    sql(
      `select json_build_object('key',e.object_key,'body',encode(f.payload,'base64'),'digest',e.sha256) from private.evidence e join private.service_files f using(id) join private.service_orders o on o.id=e.operation_id where e.id='${id}' and o.customer like 'Pessoa de teste %';`,
    ),
  );
  const path = ".local/worker-service-" + randomUUID(),
    key = "vivace-development-privado/" + row.key;
  const cli = (op: string, file: string) =>
    execFileSync(
      process.execPath,
      [
        "node_modules/wrangler/bin/wrangler.js",
        "r2",
        "object",
        op,
        key,
        "--local",
        "--file",
        file,
      ],
      { stdio: "pipe" },
    );
  try {
    writeFileSync(path, Buffer.from(row.body, "base64"), {
      mode: 0o600,
      flag: "wx",
    });
    cli("put", path);
    cli("get", path + ".copia");
    const digest = createHash("sha256")
      .update(readFileSync(path + ".copia"))
      .digest("hex");
    if (digest !== row.digest)
      throw new Error("Hash da cópia emulada divergente");
    sql(`select private.confirm_service_archive('${id}','${digest}');`);
  } finally {
    for (const f of [path, path + ".copia"]) {
      try {
        unlinkSync(f);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
    }
  }
}
