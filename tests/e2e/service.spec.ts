import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { archiveEmulated } from "./service-r2";
import type { Page } from "@playwright/test";
test("recebe, transfere ao ourives e devolve a joia com fotos, assinatura e PDFs", async ({
  page,
  browser,
}) => {
  test.setTimeout(150000);
  const accounts: { email: string; password: string }[] = JSON.parse(
    readFileSync(".local/contas.json", "utf8"),
  );
  const a = accounts.find((x) => x.email.startsWith("vendedor@"))!;
  await page.goto("/acesso");
  await page.getByLabel("E-mail corporativo").fill(a.email);
  await page.getByLabel("Senha", { exact: true }).fill(a.password);
  await page.getByRole("button", { name: "Entrar no painel" }).click();
  await page.waitForURL("**/painel/dashboard");
  await page.goto("/painel/manutencoes");
  await page.getByRole("link", { name: "Nova ordem" }).click();
  const name = "Pessoa de teste " + crypto.randomUUID().slice(0, 8);
  await page.getByLabel("Nome do cliente").fill(name);
  await page.getByLabel("Telefone", { exact: true }).fill("11990001122");
  await page.getByLabel("Identificação para retirada").fill("TEST-123");
  await page.getByLabel("Local de recebimento").selectOption({ index: 1 });
  await page.getByLabel("Descrição da peça").fill("Aliança de teste");
  await page.getByLabel("Material", { exact: true }).fill("Ouro");
  await page.getByLabel("Estado de conservação").fill("Usada");
  await page.getByLabel("Arranhões e avarias").fill("Marca no aro");
  await page.getByLabel("Serviço solicitado").fill("Ajuste de aro");
  await page.getByLabel("Previsão de conclusão").fill("2099-01-01");
  const creating = page.waitForResponse(
    (r) => r.url().endsWith("/api/ordens"),
    { timeout: 8000 },
  );
  await page
    .getByRole("button", { name: "Continuar para fotografias" })
    .click();
  const created = await creating;
  expect(created.ok(), (await created.json()).erro).toBe(true);
  await page.waitForURL("**/manutencoes?ordem=*");
  await page.getByLabel("Peça fotografada").selectOption({ index: 1 });
  await page.evaluate(() => {
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        const c = document.createElement("canvas");
        c.width = 640;
        c.height = 480;
        const ctx = c.getContext("2d")!;
        const stream = c.captureStream(15);
        const timer = setInterval(() => {
          if (!stream.active) {
            clearInterval(timer);
            return;
          }
          ctx.fillStyle = "#fafafa";
          ctx.fillRect(0, 0, 640, 480);
          ctx.strokeStyle = "#be952f";
          ctx.lineWidth = 12;
          ctx.beginPath();
          ctx.arc(320, 240, 80, 0, Math.PI * 2);
          ctx.stroke();
        }, 70);
        return stream;
      },
    });
  });
  await page.getByRole("button", { name: "Abrir câmera" }).click();
  await expect
    .poll(() =>
      page.locator("video").evaluate((v) => (v as HTMLVideoElement).videoWidth),
    )
    .toBeGreaterThan(0);
  await page.getByRole("button", { name: "Fotografar", exact: true }).click();
  await page.getByRole("button", { name: "Registrar fotografia" }).click();
  await page
    .getByRole("button", { name: "Ampliar fotografia de recebimento" })
    .click();
  const full = page.getByRole("img", { name: "Evidência ampliada" });
  await expect
    .poll(() => full.evaluate((i) => (i as HTMLImageElement).naturalWidth))
    .toBe(640);
  const src = await full.getAttribute("src");
  const ticket = await page.request.get(src!, { maxRedirects: 0 });
  expect(ticket.status()).toBe(307);
  if (new URL(page.url()).port === "3051") {
    archiveEmulated(src!.split("/").pop()!);
    const archived = await page.request.get(src!);
    expect(archived.status()).toBe(200);
    expect(archived.headers()["content-type"]).toMatch(/image\/(webp|jpeg)/);
  }
  const unsigned = new URL(ticket.headers().location, page.url());
  unsigned.searchParams.set("sig", "0".repeat(64));
  expect((await page.request.get(unsigned.toString())).status()).toBe(404);
  await page.getByRole("button", { name: "Fechar ampliação" }).click();
  await page.getByLabel("Conferi as peças").check();
  await page
    .getByRole("button", { name: "Confirmar recebimento e emitir comprovante" })
    .click();
  const receipt = page.getByRole("link", { name: "PDF de recebimento" });
  await expect(receipt).toBeVisible();
  const response = await page.request.get(
    (await receipt.getAttribute("href"))!,
  );
  expect(response.headers()["content-type"]).toContain("application/pdf");
  expect(
    (await PDFDocument.load(await response.body())).getPageCount(),
  ).toBeGreaterThan(0);
  async function advance(p: Page, state: string) {
    await p.getByLabel("Próxima situação").selectOption(state);
    await p
      .getByLabel(/Resultado da etapa|Referência do aceite do orçamento/)
      .fill("Conferência fictícia da suíte");
    await p.getByRole("button", { name: "Registrar etapa" }).click();
    await expect(
      p.locator(".tag").filter({ hasText: state }).first(),
    ).toBeVisible();
  }
  for (const step of [
    "Aguardando avaliação",
    "Aguardando orçamento",
    "Aguardando aprovação",
    "Orçamento aprovado",
  ])
    await advance(page, step);
  async function transfer(p: Page, state: string, recipient?: string) {
    await p.getByText("Transferir responsabilidade", { exact: true }).click();
    await p.getByLabel("Finalidade").selectOption(state);
    await p
      .getByLabel("Destinatário da transferência")
      .selectOption(recipient ? { label: recipient } : { index: 1 });
    await p.getByLabel("Local de destino").selectOption({ index: 1 });
    await p
      .getByLabel(
        /Motivo da transferência|Serviços executados e motivo do retorno/,
      )
      .fill("Conferido no balcão de teste");
    await p
      .getByRole("button", { name: "Solicitar aceite do destinatário" })
      .click();
    await expect(
      p.getByRole("heading", { name: "Transferência aguardando aceite" }),
    ).toBeVisible();
  }
  await transfer(page, "Enviada ao ourives");
  const ctx = await browser.newContext({ baseURL: new URL(page.url()).origin });
  try {
    const smith = await ctx.newPage(),
      account = accounts.find((x) => x.email.startsWith("ourives@"))!;
    await smith.goto("/acesso");
    await smith.getByLabel("E-mail corporativo").fill(account.email);
    await smith.getByLabel("Senha", { exact: true }).fill(account.password);
    await smith.getByRole("button", { name: "Entrar no painel" }).click();
    await smith.waitForURL("**/painel/dashboard");
    await smith.goto(page.url());
    await smith
      .getByRole("button", { name: "Confirmar que recebi as peças" })
      .click();
    await advance(smith, "Em manutenção");
    await transfer(smith, "Retornou à joalheria", "Lia Costa");
  } finally {
    await ctx.close();
  }
  await page.reload();
  await page
    .getByRole("button", { name: "Confirmar que recebi as peças" })
    .click();
  await advance(page, "Conferência de qualidade");
  await advance(page, "Disponível para retirada");
  const finalImage = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 80;
    c.height = 60;
    return c.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Peça fotografada").selectOption({ index: 1 });
  await page
    .getByLabel("Selecionar imagem")
    .setInputFiles({
      name: "teste.png",
      mimeType: "image/png",
      buffer: Buffer.from(finalImage, "base64"),
    });
  await page.getByRole("button", { name: "Registrar fotografia" }).click();
  await expect(
    page.getByRole("button", { name: "Ampliar fotografia de devolucao" }),
  ).toBeVisible();
  await page.getByLabel("Estado final da peça").fill("Aro ajustado");
  await page.getByLabel("Nome de quem recebe").fill(name);
  await page.getByLabel("Identificação conferida na retirada").fill("TEST-123");
  const signature = page.getByLabel("Área de assinatura do recebedor");
  await signature.scrollIntoViewIfNeeded();
  const box = await signature.boundingBox();
  if (!box) throw new Error("Área de assinatura indisponível");
  await page.mouse.move(box.x + 20, box.y + 25);
  await page.mouse.down();
  await page.mouse.move(box.x + 65, box.y + 45, { steps: 5 });
  await page.mouse.move(box.x + 85, box.y + 20, { steps: 5 });
  await page.mouse.up();
  await page.getByLabel("Confirmo o recebimento das peças descritas").check();
  await page
    .getByRole("button", { name: "Confirmar retirada e emitir comprovante" })
    .click();
  const pickup = page.getByRole("link", { name: "PDF de retirada" });
  await expect(pickup).toBeVisible();
  expect(
    (await page.request.get((await pickup.getAttribute("href"))!)).status(),
  ).toBe(200);
  await page.goto("/painel/manutencoes");
  await page.getByLabel("Cliente, telefone ou número da ordem").fill(name);
  await page.getByRole("button", { name: "Pesquisar ordens" }).click();
  await expect(page.getByRole("cell", { name: new RegExp(name) })).toHaveCount(
    1,
  );
});
