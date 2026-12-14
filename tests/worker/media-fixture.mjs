import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { localDocker } from "../../scripts/local-docker.mjs";
export function prepareMedia() {
  localDocker();
  const bytes = Buffer.from([255, 216, 255, 224, 0, 2, 255, 217]);
  const hash = createHash("sha256").update(bytes).digest("hex");
  const path = ".local/worker-fixture.jpg";
  writeFileSync(path, bytes);
  execFileSync(
    process.execPath,
    [
      "node_modules/wrangler/bin/wrangler.js",
      "r2",
      "object",
      "put",
      "vivace-development-privado/catalogo/" + hash + ".jpg",
      "--local",
      "--file",
      path,
    ],
    { stdio: "pipe" },
  );
  const id = randomUUID();
  const sql = `begin;
  insert into private.products(id,sku,name,details) values('${id}','WORKER-${id}','Foto fictícia','{}');
  insert into private.pieces(id,reference,product) values('${id}','WORKER-${id}','${id}');
  insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id)
   select '${id}',1,(select id from private.locations where kind<>'Externo' limit 1),id,'Disponível','Validação de foto',id,gen_random_uuid() from public.profiles where role='gerente' limit 1;
  insert into private.product_photos(id,product,jpeg) values('${id}','${id}','${bytes.toString("base64")}');
  select private.confirm_catalog_photo('produto','${id}','${hash}');
  commit;`;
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
      "-Xq",
      "-v",
      "ON_ERROR_STOP=1",
      "-U",
      "postgres",
    ],
    { input: sql, stdio: ["pipe", "pipe", "pipe"] },
  );
  return { path: "/fotos/" + id + "/" + hash, bytes };
}
