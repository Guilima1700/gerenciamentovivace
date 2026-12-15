import { test, expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { execFileSync } from "node:child_process";

for (const channel of ["administrativo", "email"] as const)
  test(
    "entrega com custódia em três contas e comprovante por " + channel,
    async ({ page, browser, baseURL }) => {
      test.setTimeout(150000);
      const accounts: { email: string; password: string }[] = JSON.parse(
        readFileSync(".local/contas.json", "utf8"),
      );
      const user = (role: string) =>
        accounts.find((a) => a.email.startsWith(role + "@"))!;
      const login = async (p: Page, role: string) => {
        await p.goto("/acesso");
        await p.getByLabel("E-mail corporativo").fill(user(role).email);
        await p.getByLabel("Senha", { exact: true }).fill(user(role).password);
        await p.getByRole("button", { name: "Entrar no painel" }).click();
        await p.waitForURL(
          role === "motoboy" ? "**/painel/entregas" : "**/painel/dashboard",
        );
      };
      const lab = parseEnv(readFileSync(".local/stack.env", "utf8"));
      if (!lab.ANON_KEY)
        throw new Error("Chave pública do laboratório ausente.");
      const db = createClient("http://127.0.0.1:56421", lab.ANON_KEY, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const session = await db.auth.signInWithPassword(user("gerente"));
      if (session.error) throw new Error("Login do gerente indisponível");
      const manager = session.data.user!.id,
        ref = "TEST-LOG-" + crypto.randomUUID().slice(0, 8);
      const stock = async (op: string, d: Record<string, unknown>) => {
        const { data, error } = await db.rpc("stock_command", {
          op,
          d,
          req: crypto.randomUUID(),
        });
        if (error) throw new Error("Fixture patrimonial: " + error.message);
        return data as string;
      };
      const loc = await stock("local", { nome: ref, tipo: "Gaveta" });
      const product = await stock("produto", {
        sku: ref,
        nome: "Anel logístico de teste",
        preco: "1900",
      });
      const piece = await stock("entrada", {
        codigo: ref,
        produto: product,
        destino: loc,
        origem: "Fornecedor sintético",
        motivo: "Teste",
        data: "2026-12-14",
      });
      await stock("mover", {
        tipo: "Venda",
        peca: piece,
        versao: 1,
        destino: loc,
        responsavel: manager,
        motivo: "Venda fictícia",
        ordem: ref,
      });
      const supervisor = await browser.newPage({ baseURL }),
        driver = await browser.newPage({
          baseURL,
          viewport: { width: 390, height: 844 },
        });
      try {
        await login(supervisor, "gerente");
        await supervisor.goto("/painel/entregas");
        await supervisor
          .locator("summary")
          .filter({ hasText: "Pedro Luz" })
          .click();
        await supervisor
          .getByLabel("Telefone do entregador")
          .fill("11999999999");
        await supervisor
          .getByLabel("Identificação do entregador")
          .fill("SIM-22");
        await supervisor
          .getByLabel("Transportadora ou autônomo")
          .fill("Teste local");
        await supervisor
          .getByLabel("Autorização de transporte")
          .selectOption("true");
        await supervisor
          .getByRole("button", { name: "Salvar cadastro" })
          .click();
        await expect(
          supervisor.getByText("Pedro Luz · Autorizado", { exact: true }),
        ).toBeVisible();
        await login(page, "vendedor");
        await page.goto("/painel/entregas?nova=1");
        await page.getByLabel("Referência da venda").fill(ref);
        await page.getByLabel("Nome do destinatário").fill("Cliente " + ref);
        await page.getByLabel("Telefone do destinatário").fill("11990009900");
        await page
          .getByLabel("Motoboy autorizado")
          .selectOption({ label: "Pedro Luz" });
        await page.getByLabel("Situação do pagamento").selectOption("Pago");
        await page.getByLabel("Previsão de entrega").fill("2099-01-01T14:00");
        for (const [label, value] of Object.entries({
          "Rua ou avenida": "Rua de teste",
          Número: "45",
          Bairro: "Centro",
          Cidade: "São Paulo",
          UF: "SP",
          CEP: "01001000",
        }))
          await page.getByLabel(label, { exact: true }).fill(value);
        await page.getByLabel("Códigos individuais").fill(ref);
        await page
          .getByRole("button", { name: "Registrar solicitação" })
          .click();
        await page.waitForURL("**/entregas?id=*");
        const url = page.url();
        const photo = await page.evaluate(() => {
          const c = document.createElement("canvas");
          c.width = c.height = 100;
          return c.toDataURL("image/png").split(",")[1];
        });
        await page.getByLabel("Fotografia da embalagem").setInputFiles({
          name: "embalagem.png",
          mimeType: "image/png",
          buffer: Buffer.from(photo, "base64"),
        });
        await page
          .getByRole("button", { name: "Registrar fotografia" })
          .click();
        await expect(
          page.getByRole("link", { name: /Visualizar fotografia/ }),
        ).toBeVisible();
        await supervisor.goto(url);
        const mailLab = (task: string) => {
          const claims = JSON.parse(
            Buffer.from(
              session.data.session!.access_token.split(".")[1],
              "base64url",
            ).toString("utf8"),
          );
          execFileSync(
            process.platform === "win32" ? "python" : "python3",
            [
              "tests/integration/delivery_mail_lab.py",
              task,
              ref,
              new URL(url).searchParams.get("id")!,
              manager,
              claims.session_id,
              baseURL!,
            ],
            { stdio: "pipe" },
          );
        };
        if (channel === "email") {
          mailLab("approve");
          await supervisor.reload();
        } else {
          await supervisor
            .getByLabel("Referência independente")
            .fill("Conferência da venda fictícia");
          await supervisor
            .getByRole("button", { name: "Autorizar destino e expedição" })
            .click();
        }
        await expect(supervisor.locator("strong.tag")).toHaveText("Autorizada");
        await login(driver, "motoboy");
        await driver.goto(url);
        await expect(driver.getByText("R$", { exact: false })).toHaveCount(0);
        await driver
          .getByRole("button", { name: "Confirmar recebimento das peças" })
          .click();
        await expect(driver.locator("strong.tag")).toHaveText(
          "Recebida pelo motoboy",
        );
        await supervisor.reload();
        await supervisor
          .getByRole("button", { name: "Confirmar saída física" })
          .click();
        await expect(supervisor.locator("strong.tag")).toHaveText(
          "Em transporte",
        );
        await supervisor.goto("/painel/entregas");
        await supervisor
          .getByRole("link", { name: "Mercadorias em transporte" })
          .click();
        await expect(
          supervisor.getByRole("cell", {
            name: ref + " · Anel logístico de teste",
            exact: true,
          }),
        ).toBeVisible();
        await supervisor.goto(url);
        await driver.reload();
        await driver.getByRole("checkbox", { name: ref }).check();
        await driver
          .getByRole("button", { name: "Solicitar confirmação do cliente" })
          .click();
        await expect(driver.locator("strong.tag")).toHaveText("A confirmar");
        await supervisor.reload();
        if (channel === "email") {
          await expect(
            supervisor.getByRole("button", {
              name: "Registrar confirmação administrativa",
            }),
          ).toHaveCount(0);
          mailLab("send");
          const customer = await browser.newPage({ baseURL });
          try {
            const api = "http://127.0.0.1:56424/api/v1";
            const search = await customer.request.get(api + "/search", {
              params: { query: "to:" + ref.toLowerCase() + "@example.invalid" },
            });
            const [mail] = (await search.json()).messages;
            const message = await (
              await customer.request.get(api + "/message/" + mail.ID)
            ).json();
            const token = String(message.Text).match(
              /confirmar-entrega#([0-9a-f]{64})/,
            )?.[1];
            if (!token) throw new Error("Mensagem sem link de confirmação.");
            const open = async () => {
              await customer.goto("/confirmar-entrega");
              await customer.evaluate((t) => {
                location.hash = t;
                location.reload();
              }, token);
            };
            await open();
            await expect(
              customer.getByText(ref, { exact: true }),
            ).toBeVisible();
            await customer
              .getByLabel("Nome de quem recebeu")
              .fill("Recebedora fictícia");
            await customer.getByRole("checkbox").check();
            await customer
              .getByRole("button", { name: "Confirmar recebimento" })
              .click();
            await expect(customer.getByRole("status")).toHaveText(
              "Recebimento confirmado.",
            );
            await open();
            await expect(customer.getByRole("status")).toContainText(
              "já utilizado",
            );
          } finally {
            await customer.close();
          }
          await supervisor.reload();
        } else {
          await supervisor
            .getByLabel("Nome de quem recebeu")
            .fill("Recebedora fictícia");
          await supervisor
            .getByLabel("Como o recebimento foi confirmado")
            .fill("Ligação de teste ao número verificado");
          await supervisor
            .getByRole("button", {
              name: "Registrar confirmação administrativa",
            })
            .click();
        }
        await expect(supervisor.locator("strong.tag")).toHaveText("Concluída");
        await supervisor
          .getByRole("link", { name: "Abrir comprovante para impressão" })
          .first()
          .click();
        await expect(
          supervisor.getByRole("heading", {
            name: "Comprovante de entrega ao cliente",
          }),
        ).toBeVisible();
        await expect(
          supervisor.getByText(
            channel === "email"
              ? "Link independente de uso único"
              : "Administrativa · menor segurança",
            { exact: true },
          ),
        ).toBeVisible();
      } finally {
        await supervisor.close();
        await driver.close();
        await db.auth.signOut();
      }
    },
  );
