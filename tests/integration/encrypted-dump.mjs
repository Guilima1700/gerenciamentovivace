import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import {
  createReadStream,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { join, resolve, dirname } from "node:path";

async function hashFile(path) {
  const hash = createHash("sha256");
  for await (const part of createReadStream(path)) hash.update(part);
  return hash.digest("hex");
}

// O laboratório recupera o arquivo do cofre antes de fornecê-lo ao pg_restore.
export async function recoverEncryptedDump(archive) {
  const base = resolve(".local");
  const dir = mkdtempSync(join(base, "ensaio-dr-"));
  const env = {
    ...process.env,
    RESTIC_PASSWORD: randomBytes(32).toString("hex"),
  };
  const docker = (args) =>
    execFileSync("docker", args, { env, stdio: ["ignore", "pipe", "inherit"] });
  const compose = [
    "compose",
    "-f",
    "compose.yaml",
    "-p",
    "vivace-fundacao",
    "--env-file",
    ".local/stack.env",
    "cp",
  ];
  const restic = (args) =>
    docker([
      "run",
      "--rm",
      "--network",
      "none",
      "--mount",
      "type=bind,source=" + dir + ",target=/ensaio",
      "-w",
      "/ensaio/origem",
      "-e",
      "RESTIC_PASSWORD",
      "restic/restic:0.18.1",
      "-r",
      "/ensaio/cofre",
      ...args,
    ]);
  try {
    const source = join(dir, "origem");
    mkdirSync(join(source, "media"), { recursive: true });
    docker([...compose, "db:" + archive, join(source, "database.dump")]);
    writeFileSync(join(source, "media", "teste.bin"), randomBytes(256));
    restic(["init"]);
    restic(["backup", "--host", "vivace-development", "."]);
    restic(["check", "--read-data"]);
    restic(["restore", "latest", "--target", "/ensaio/restaurado"]);
    for (const name of ["database.dump", "media/teste.bin"]) {
      if (
        (await hashFile(join(source, name))) !==
        (await hashFile(join(dir, "restaurado", name)))
      )
        throw new Error("Snapshot recuperado com hash divergente.");
    }
    docker([
      ...compose,
      join(dir, "restaurado", "database.dump"),
      "db:" + archive,
    ]);
    console.log(
      "Cofre restic recuperado offline com hashes do dump e do objeto conferidos.",
    );
  } finally {
    if (dirname(dir) === base) rmSync(dir, { recursive: true, force: true });
  }
}
