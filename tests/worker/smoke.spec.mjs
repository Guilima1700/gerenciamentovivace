import { readFileSync } from "node:fs";
import { test } from "@playwright/test";
import { prepareMedia } from "./media-fixture.mjs";
const origin = "http://127.0.0.1:3051";
test("Worker local preserva sessão, consulta patrimonial e acesso privado ao R2", async ({
  browser,
}) => {
  const resp = await fetch(origin + "/painel/estoque", { redirect: "manual" });
  if (
    ![302, 303, 307, 308].includes(resp.status) ||
    !resp.headers.get("location")?.endsWith("/acesso") ||
    !resp.headers.get("cache-control")?.includes("no-store")
  )
    throw new Error("Proteção do painel no Worker inválida.");
  const media = prepareMedia();
  if ((await fetch(origin + media.path)).status !== 404)
    throw new Error("Foto acessível sem sessão.");
  const acct = JSON.parse(readFileSync(".local/contas.json", "utf8")).find(
    (a) => a.email.startsWith("gerente@"),
  );
  const page = await browser.newPage({ baseURL: origin });
  await page.goto("/acesso");
  await page.getByLabel("E-mail corporativo").fill(acct.email);
  await page.getByLabel("Senha", { exact: true }).fill(acct.password);
  await page.getByRole("button", { name: "Entrar no painel" }).click();
  await page.getByRole("heading", { name: "Painel de controle" }).waitFor();
  await page.goto("/painel/estoque");
  await page.getByLabel("Pesquisar peça, SKU ou característica").waitFor();
  const photo = await page.request.get(media.path);
  if (
    photo.status() !== 200 ||
    !(await photo.body()).equals(media.bytes) ||
    !photo.headers()["cache-control"]?.includes("no-store")
  )
    throw new Error("Leitura privada do R2 local divergente.");
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await page.waitForURL("**/acesso");
  console.log(
    "Worker local validado com login, estoque, foto privada em R2 e logout.",
  );
});
