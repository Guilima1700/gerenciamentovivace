import { startStack, url } from "./local-stack.mjs";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

console.log("Inicializando os serviços locais Vivace…");
const settings = await startStack();
const admin = createClient(url, settings.SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const environment =
  "SUPABASE_URL=" +
  url +
  "\nSUPABASE_PUBLISHABLE_KEY=" +
  settings.ANON_KEY +
  "\nAPP_ORIGIN=http://127.0.0.1:3000\n";
if (!existsSync(".env.local"))
  await writeFile(".env.local", environment, { flag: "wx", mode: 0o600 });
await writeFile(".local/worker-test.env", "VIVACE_ENV=development\n" + environment, {mode:0o600});
await mkdir(".local", { recursive: true });
const path = ".local/contas.json";
const records = existsSync(path)
  ? JSON.parse(await readFile(path, "utf8"))
  : [];
const people = [
  ["proprietaria", "Helena Duarte"],
  ["administrador", "Caio Nunes"],
  ["gerente", "Clara Prado"],
  ["vendedor", "Lia Costa"],
  ["estoquista", "Lucas Reis"],
  ["financeiro", "Rita Alves"],
  ["ourives", "Artur Lima"],
  ["motoboy", "Pedro Luz"],
];
const listing = await admin.auth.admin.listUsers({ perPage: 1000 });
if (listing.error) throw new Error("Falha na consulta local de contas.");
for (const [role, name] of people) {
  const email = role + "@vivace.example";
  let record = records.find((r) => r.email === email);
  let user = listing.data.users.find((u) => u.email === email);
  if (!user) {
    if (!record) {
      record = { email, password: randomBytes(24).toString("base64url") };
      records.push(record);
      await writeFile(path, JSON.stringify(records, null, 2), { mode: 0o600 });
    }
    const created = await admin.auth.admin.createUser({
      email,
      password: record.password,
      email_confirm: true,
    });
    if (created.error) throw new Error("Falha ao criar conta local: " + role);
    user = created.data.user;
  }
  const profile = await admin
    .from("profiles")
    .upsert(
      { id: user.id, display_name: name, role },
      { onConflict: "id", ignoreDuplicates: true },
    );
  if (profile.error)
    throw new Error("Falha ao criar perfil local: " + profile.error.code);
}
console.log("Serviços disponíveis. Contas fictícias em .local/contas.json.");
