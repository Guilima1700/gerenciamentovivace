import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { readFileSync, readdirSync } from "node:fs";
import { beforeAll, beforeEach, afterEach, afterAll, expect, it } from "vitest";

const db = new PGlite({ extensions: { pgcrypto } });
const uid = "00000000-0000-4000-8000-000000000001",
  sid = "00000000-0000-4000-8000-000000000002";
const key = "00000000-0000-4000-8000-000000000003";
beforeAll(async () => {
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create table auth.sessions(id uuid primary key,user_id uuid,created_at timestamptz default now(),user_agent text,not_after timestamptz);
 create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
 create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
 grant usage on schema auth to authenticated;
 insert into auth.users values ('${uid}'); insert into auth.sessions(id,user_id) values ('${sid}','${uid}');`);
  for (const file of readdirSync("supabase/migrations").sort())
    await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
  await db.query(
    "insert into public.profiles values ($1,'Teste Local','administrador',true)",
    [uid],
  );
});
beforeEach(async () => {
  await db.exec("begin");
});
afterEach(async () => {
  await db.exec("rollback");
});
afterAll(async () => {
  await db.close();
});
async function sign(aal = "aal2", session = sid) {
  await db.query("select set_config('request.jwt.claims',$1,true)", [
    JSON.stringify({ sub: uid, session_id: session, aal }),
  ]);
  await db.exec("set local role authenticated");
}
const save = (name = "Vivace Teste", version = 1, request = key) =>
  db.query("select public.save_company($1,'America/Sao_Paulo',$2,$3)", [
    name,
    version,
    request,
  ]);
it("administra exceções somente em outra conta operacional e reconhece a repetição", async () => {
  const employee = "00000000-0000-4000-8000-000000000007";
  await db.query("insert into auth.users values ($1)", [employee]);
  await db.query(
    "insert into public.profiles values ($1,'Teste Equipe','vendedor',true)",
    [employee],
  );
  await sign();
  const change = () =>
    db.query(
      "select public.set_staff_access($1,'auditoria.ler',true,null,$2)",
      [employee, key],
    );
  await change();
  await change();
  expect(
    (
      await db.query(
        "select override_value,inherited from public.staff_access($1) where code='auditoria.ler'",
        [employee],
      )
    ).rows,
  ).toEqual([{ override_value: true, inherited: false }]);
  await expect(
    db.query(
      "select public.set_staff_access($1,'auditoria.ler',false,null,$2)",
      [employee, crypto.randomUUID()],
    ),
  ).rejects.toThrow("Versão desatualizada");
});
it("impede modificar os próprios privilégios", async () => {
  await sign();
  await expect(
    db.query(
      "select public.set_staff_access($1,'auditoria.ler',true,null,$2)",
      [uid, key],
    ),
  ).rejects.toThrow("Perfil protegido");
});
it("exige o segundo fator administrativo inclusive no RPC", async () => {
  await sign("aal1");
  expect((await db.query("select * from public.company")).rows).toHaveLength(0);
  await expect(save()).rejects.toThrow("Acesso negado");
});
it("nega uma sessão revogada mesmo com claims anteriores", async () => {
  await db.exec("delete from auth.sessions");
  await sign();
  expect((await db.query("select * from public.profiles")).rows).toHaveLength(
    0,
  );
  await expect(save()).rejects.toThrow("Acesso negado");
});
it("respeita negação individual e bloqueio de perfil", async () => {
  await db.query(
    "insert into private.user_permissions values ($1,'empresa.editar',false)",
    [uid],
  );
  await sign();
  expect(
    (await db.query("select * from public.my_permissions()")).rows,
  ).not.toContainEqual({ my_permissions: "empresa.editar" });
  await db.exec(
    "reset role; update public.profiles set active=false; set local role authenticated",
  );
  expect(
    (await db.query("select * from public.my_permissions()")).rows,
  ).toHaveLength(0);
});
it("repetição idêntica mantém uma única mudança e evento", async () => {
  await sign();
  await save();
  await save();
  expect((await db.query("select version from public.company")).rows).toEqual([
    { version: 2 },
  ]);
  expect(
    (
      await db.query(
        "select id from public.audit_events where event='empresa.atualizada'",
      )
    ).rows,
  ).toHaveLength(1);
});
it("rejeita a chave reutilizada com conteúdo diferente", async () => {
  await sign();
  await save();
  await expect(save("Outro nome")).rejects.toThrow("Chave reutilizada");
});
it("rejeita alteração sobre versão desatualizada", async () => {
  await sign();
  await save();
  await expect(save("Outro", 1, crypto.randomUUID())).rejects.toThrow(
    "Versão desatualizada",
  );
});
it("proíbe DML direto de configurações", async () => {
  await sign();
  await expect(
    db.exec("update public.company set name='Inválido'"),
  ).rejects.toThrow(/permission denied/);
});
it("proíbe autoatribuição de perfil", async () => {
  await sign();
  await expect(
    db.exec("update public.profiles set role='proprietaria'"),
  ).rejects.toThrow(/permission denied/);
});
it("mantém o histórico de auditoria imutável", async () => {
  await expect(db.exec("delete from public.audit_events")).rejects.toThrow(
    "Histórico imutável",
  );
});
it("exige o próximo número de sequência na custódia", async () => {
  await db.exec(
    `insert into private.locations values ('${key}','Cofre');insert into private.pieces values ('${sid}','A1')`,
  );
  await expect(
    db.query(
      "insert into private.custody_events(piece_id,sequence_no,location_id,custodian_id,state,reason,actor_id,request_id) values ($1,2,$2,$3,'guardada','entrada',$3,$2)",
      [sid, key, uid],
    ),
  ).rejects.toThrow("Sequência inválida");
});
it("conta cinco meses após conclusão e suspende expurgo com bloqueio ativo", async () => {
  await db.query(
    "insert into private.operations(id,kind,opened_at) values ($1,'manutencao',now()-interval '8 months')",
    [sid],
  );
  await db.query(
    "insert into private.evidence(operation_id,phase,object_key,sha256,captured_by) values ($1,'recebimento','teste',repeat('a',64),$2)",
    [sid, uid],
  );
  const count = async () =>
    (await db.query("select id from private.purge_candidates")).rows.length;
  expect(await count()).toBe(0);
  await db.exec(
    "update private.operations set completed_at=now()-interval '4 months 28 days'",
  );
  expect(await count()).toBe(0);
  await db.exec(
    "update private.operations set completed_at=now()-interval '5 months 1 day'",
  );
  expect(await count()).toBe(1);
  for (const reason of ["reclamacao", "investigacao"]) {
    await db.query(
      "insert into private.retention_holds(operation_id,reason,opened_by) values ($1,$2,$3)",
      [sid, reason, uid],
    );
    expect(await count()).toBe(0);
    await db.exec(
      "update private.retention_holds set released_at=now() where released_at is null",
    );
    expect(await count()).toBe(1);
  }
});
