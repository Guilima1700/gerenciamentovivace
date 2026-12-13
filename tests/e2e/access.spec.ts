import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { localAdmin } from "./local-admin";
import { randomBytes, createHmac } from "node:crypto";

const accounts: { email: string; password: string }[] = JSON.parse(
  readFileSync(".local/contas.json", "utf8"),
);
async function enter(page: Page, account: { email: string; password: string }) {
  await page.goto("/acesso");
  await page.getByLabel("E-mail corporativo").fill(account.email);
  await page.getByLabel("Senha", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Entrar no painel" }).click();
}
function totp(secret: string) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567",
    bits = secret
      .replace(/=/g, "")
      .split("")
      .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
      .join("");
  const bytes = Buffer.from(
    (bits.match(/.{8}/g) || []).map((b) => parseInt(b, 2)),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", bytes).update(counter).digest(),
    offset = hash[hash.length - 1] & 15;
  return ((hash.readUInt32BE(offset) & 0x7fffffff) % 1000000)
    .toString()
    .padStart(6, "0");
}
test("acesso anônimo e recuperação em tela móvel", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/painel/configuracoes");
  await expect(page).toHaveURL(/\/acesso$/);
  await page.getByRole("link", { name: "Esqueci minha senha" }).click();
  await expect(
    page.getByRole("heading", { name: "Recuperar acesso" }),
  ).toBeVisible();
  await page
    .getByLabel("E-mail corporativo")
    .fill("inexistente@vivace.example");
  await page.getByRole("button", { name: "Enviar instruções" }).click();
  await expect(page.getByRole("status")).toContainText("Se houver");
});
test("conta operacional navega e só acessa os módulos autorizados", async ({
  page,
}) => {
  const account = accounts.find((a) => a.email.startsWith("motoboy@"))!;
  await enter(page, account);
  await expect(
    page.getByRole("heading", { name: "Painel de controle" }),
  ).toBeVisible();
  await page.goto("/painel/seguranca");
  await expect(page.getByText("Esta sessão")).toBeVisible();
  await page.goto("/painel/configuracoes");
  await expect(
    page.getByRole("heading", { name: "Configurações" }),
  ).toHaveCount(0);
  await page.goto("/painel/entregas");
  await expect(
    page.getByRole("heading", { name: "Módulo previsto" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sair da conta" }).click();
  await expect(page).toHaveURL(/\/acesso$/);
  await page.goto("/painel/seguranca");
  await expect(page).toHaveURL(/\/acesso$/);
});
test("provisionamento TOTP com conta de teste isolada e leitura da empresa", async ({
  page,
}) => {
  const admin = localAdmin();
  const email = "teste-mfa-" + crypto.randomUUID() + "@vivace.example",
    password = randomBytes(18).toString("hex");
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (result.error || !result.data.user)
    throw new Error("Falha no provisionamento de teste.");
  const id = result.data.user.id;
  try {
    const profile = await admin.from("profiles").insert({
      id,
      display_name: "Teste automatizado",
      role: "administrador",
    });
    if (profile.error) throw new Error(profile.error.code);
    await enter(page, { email, password });
    await expect(page).toHaveURL(/verificar/);
    await page.goto("/painel/configuracoes");
    await expect(page).toHaveURL(/verificar/);
    await page.getByRole("button", { name: "Vincular autenticador" }).click();
    await page.getByText("Inserir chave manualmente").click();
    const secret = await page.locator(".qr code").innerText();
    await page.getByLabel("Código do autenticador").fill(totp(secret));
    await page.getByRole("button", { name: "Verificar código" }).click();
    await expect(
      page.getByRole("heading", { name: "Painel de controle" }),
    ).toBeVisible();
    await page.goto("/painel/configuracoes");
    await expect(page.getByLabel("Nome da empresa")).toHaveValue(/.+/);
    await page.goto("/painel/funcionarios");
    await page.getByRole("link", { name: "Pedro Luz" }).click();
    await expect(
      page.getByRole("heading", { name: "Permissões individuais" }),
    ).toBeVisible();
    await expect(page.getByLabel("Permissão: Consultar auditoria")).toHaveValue(
      "herdar",
    );
  } finally {
    const removed = await admin.from("profiles").delete().eq("id", id);
    if (removed.error) throw new Error("Falha ao limpar perfil de teste.");
    const auth = await admin.auth.admin.deleteUser(id);
    if (auth.error) throw new Error("Falha ao limpar conta de teste.");
  }
});
test("Auth recusa cadastro público", async ({ request }) => {
  const response = await request.post("http://127.0.0.1:56421/auth/v1/signup", {
    data: {
      email: "cadastro-" + crypto.randomUUID() + "@vivace.example",
      password: randomBytes(24).toString("hex"),
    },
  });
  expect(response.ok()).toBe(false);
  expect((await response.json()).error_code).toBe("signup_disabled");
});
