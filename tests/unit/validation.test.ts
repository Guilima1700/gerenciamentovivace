import { it, expect } from "vitest";
import { newPassword, settings, signIn } from "../../src/lib/validation";
import { catalog, canOpenModule } from "../../src/lib/catalog";
it("abre o inventário para contagem ou aprovação com consulta ao estoque", () => {
  const inventory = catalog.find(([slug]) => slug === "inventario")!;
  expect(canOpenModule(inventory, ["estoque.ler", "estoque.aprovar"])).toBe(true);
  expect(canOpenModule(inventory, ["estoque.ler", "inventario.contar"])).toBe(true);
  expect(canOpenModule(inventory, ["estoque.ler"])).toBe(false);
  expect(canOpenModule(inventory, ["estoque.aprovar"])).toBe(false);
});
it("catálogo da joalheria contém os vinte módulos sem repetição", () => {
  expect(new Set(catalog.map(([slug]) => slug)).size).toBe(20);
});
it("valida dados de acesso e recuperação", () => {
  expect(signIn.safeParse({ email: "inválido", password: "abc" }).success).toBe(
    false,
  );
  expect(newPassword.safeParse("curta").success).toBe(false);
});
it("recusa fuso não autorizado e versão inválida", () => {
  expect(
    settings.safeParse({
      name: "Vivace",
      timezone: "UTC",
      version: -1,
      request: crypto.randomUUID(),
    }).success,
  ).toBe(false);
});
