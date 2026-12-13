import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test("estoquista cadastra catálogo, individualiza peça e consulta etiqueta e histórico", async ({
  page,
}) => {
  const accounts: { email: string; password: string }[] = JSON.parse(
    readFileSync(".local/contas.json", "utf8"),
  );
  const account = accounts.find((a) => a.email.startsWith("estoquista@"))!;
  const code = "QA-" + crypto.randomUUID().slice(0, 12);
  await page.goto("/acesso");
  await page.getByLabel("E-mail corporativo").fill(account.email);
  await page.getByLabel("Senha", { exact: true }).fill(account.password);
  await page.getByRole("button", { name: "Entrar no painel" }).click();
  await page.waitForURL("**/painel/dashboard");
  await page.goto("/painel/estoque");
  await page
    .getByText("Cadastrar produto de catálogo", { exact: true })
    .click();
  const product = page
    .locator("details")
    .filter({ has: page.locator('input[name="sku"]') });
  await product
    .getByLabel("Nome", { exact: true })
    .fill("Anel de teste " + code);
  await product.getByLabel("SKU").fill(code);
  await product.getByLabel("Categoria", { exact: true }).fill(code);
  await product.getByRole("button", { name: "Cadastrar produto" }).click();
  await expect(product.getByRole("status")).toHaveText("Operação registrada.");
  await page.getByText("Entrada de unidade física", { exact: true }).click();
  await page.getByLabel("Filtrar modelos por SKU ou nome").fill(code);
  await page.getByRole("button", { name: "Buscar modelo" }).click();
  await page.waitForURL("**/estoque?modelo=" + code);
  const entry = page
    .locator("form")
    .filter({ has: page.locator('select[name="produto"]') });
  await entry
    .getByLabel("Produto de catálogo")
    .selectOption({ label: code + " · Anel de teste " + code });
  await entry.locator('[name="codigo"]').fill(code);
  await entry.locator('[name="origem"]').fill("Fornecedor de teste");
  await entry.locator('[name="data"]').fill("2026-12-12");
  await entry.locator('[name="destino"]').selectOption({ index: 1 });
  await entry.locator('[name="motivo"]').fill("Validação automatizada");
  await entry.getByRole("button", { name: "Registrar entrada" }).click();
  await expect(entry.getByRole("status")).toHaveText("Operação registrada.");
  await page.getByLabel("Pesquisar peça, SKU ou característica").fill(code);
  await page.getByRole("button", { name: "Filtrar" }).click();
  await page.getByRole("link", { name: code, exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Histórico individual" }),
  ).toBeVisible();
  await expect(page.getByAltText("qrcode")).toBeVisible();
  await expect(page.getByText("Entrada · Disponível")).toBeVisible();
  const labels = await Promise.all(
    ["qrcode", "code128"].map((alt) =>
      page.getByAltText(alt).getAttribute("src"),
    ),
  );
  const qrDimensions = Buffer.from(labels[0]!.split(",")[1], "base64")
    .toString()
    .match(/viewBox="0 0 (\d+) (\d+)"/);
  expect(qrDimensions).not.toBeNull();
  expect(qrDimensions![1]).toEqual(qrDimensions![2]);
  await page.goto("/painel/inventario");
  await page.getByText("Abrir inventário", { exact: true }).click();
  await page.getByLabel("Identificação do inventário").fill(code);
  await page.locator('input[name="categoria"]').fill(code);
  await page.getByLabel("Conferência cega").check();
  await page.getByRole("button", { name: "Iniciar conferência" }).click();
  await page.getByRole("link", { name: code + " · Aberto · Cego" }).click();
  for (const src of labels) {
    await page.evaluate((src) => {
      Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
        configurable: true,
        value: async () => {
          const img = new Image();
          img.src = src!;
          await img.decode();
          const canvas = document.createElement("canvas");
          canvas.width = 640;
          canvas.height = 480;
          const ctx = canvas.getContext("2d")!;
          const scale = Math.min(450 / img.width, 340 / img.height);
          const draw = () => {
            ctx.fillStyle = "white";
            ctx.fillRect(0, 0, 640, 480);
            ctx.drawImage(
              img,
              (640 - img.width * scale) / 2,
              (480 - img.height * scale) / 2,
              img.width * scale,
              img.height * scale,
            );
          };
          draw();
          const stream = canvas.captureStream(12);
          const timer = setInterval(() => {
            if (stream.active) draw();
            else clearInterval(timer);
          }, 80);
          return stream;
        },
      });
    }, src);
    await page.getByLabel("Código da etiqueta").fill("");
    await page.getByRole("button", { name: "Ler pela câmera" }).click();
    await expect(page.getByLabel("Código da etiqueta")).toHaveValue(code, {
      timeout: 12000,
    });
  }
  await page.getByLabel("Local observado").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Conferir peça" }).click();
  await expect(
    page.getByRole("cell", { name: code, exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Encerrar contagem" }).click();
  await expect(
    page.getByRole("cell", { name: "Conforme", exact: true }),
  ).toBeVisible();
});
