import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
const fixtures: { email: string; password: string }[] = JSON.parse(
  readFileSync(".local/contas.json", "utf8"),
);
const account = fixtures.find((f) => f.email.startsWith("ourives@"))!;
test("encerrar outras sessões revoga acesso no segundo navegador", async ({
  page,
  browser,
}) => {
  const context = await browser.newContext({
    baseURL: "http://127.0.0.1:3049",
  });
  const other = await context.newPage();
  try {
    for (const p of [other, page]) {
      await p.goto("/acesso");
      await p.getByLabel("E-mail corporativo").fill(account.email);
      await p.getByLabel("Senha", { exact: true }).fill(account.password);
      await p.getByRole("button", { name: "Entrar no painel" }).click();
      await expect(
        p.getByRole("heading", { name: "Painel de controle" }),
      ).toBeVisible();
    }
    await page.goto("/painel/seguranca");
    await page.getByRole("button", { name: "Encerrar outras sessões" }).click();
    await expect(page.getByRole("status")).toHaveText(
      "Outras sessões encerradas.",
    );
    await other.goto("/painel/seguranca");
    await expect(other).toHaveURL(/\/acesso/);
  } finally {
    await context.close();
  }
});
test("e-mail do Mailpit permite alterar senha, consumir link uma vez e entrar novamente", async ({
  page,
  request,
}) => {
  const { localAdmin } = await import("./local-admin");
  const admin = localAdmin(),
    email = "teste-recuperacao-" + crypto.randomUUID() + "@vivace.example",
    password = randomBytes(24).toString("hex"),
    nextPassword = randomBytes(24).toString("hex");
  const created = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (created.error || !created.data.user)
    throw new Error("Falha ao provisionar teste.");
  const id = created.data.user.id;
  try {
    const profile = await admin
      .from("profiles")
      .insert({ id, display_name: "Teste recuperação", role: "vendedor" });
    if (profile.error) throw new Error(profile.error.code);
    await page.goto("/acesso/recuperar");
    await page.getByLabel("E-mail corporativo").fill(email);
    await page.getByRole("button", { name: "Enviar instruções" }).click();
    await expect(page.getByRole("status")).toBeVisible();
    const mail = "http://127.0.0.1:56424/api/v1";
    let messageID = "";
    await expect
      .poll(
        async () => {
          const response = await request.get(mail + "/search", {
            params: { query: "to:" + email },
          });
          const data = await response.json();
          messageID = data.messages?.[0]?.ID || "";
          return Boolean(messageID);
        },
        { timeout: 10000 },
      )
      .toBe(true);
    const message = await (
      await request.get(mail + "/message/" + messageID)
    ).json();
    const link = (message.HTML as string).match(
      /href="([^"]+token_hash=[^"]+)"/,
    )?.[1];
    if (!link) throw new Error("Mensagem sem link de recuperação.");
    const target = new URL(link);
    await page.goto(target.pathname + target.search);
    await page.getByRole("button", { name: "Continuar recuperação" }).click();
    await expect(
      page.getByRole("heading", { name: "Nova senha" }),
    ).toBeVisible();
    await page.getByLabel("Nova senha", { exact: true }).fill(nextPassword);
    await page.getByLabel("Confirmar nova senha").fill(nextPassword);
    await page.getByRole("button", { name: "Salvar nova senha" }).click();
    await expect(page.getByRole("status")).toContainText("Senha atualizada");
    await page.goto(target.pathname + target.search);
    await page.getByRole("button", { name: "Continuar recuperação" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "expirou" }),
    ).toBeVisible();
    await page.goto("/acesso");
    await page.getByLabel("E-mail corporativo").fill(email);
    await page.getByLabel("Senha", { exact: true }).fill(nextPassword);
    await page.getByRole("button", { name: "Entrar no painel" }).click();
    await expect(
      page.getByRole("heading", { name: "Painel de controle" }),
    ).toBeVisible();
  } finally {
    const cleared = await admin.from("profiles").delete().eq("id", id);
    if (cleared.error) throw new Error("Falha ao limpar perfil temporário.");
    const removed = await admin.auth.admin.deleteUser(id);
    if (removed.error) throw new Error("Falha ao limpar conta temporária.");
  }
});
