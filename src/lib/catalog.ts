export const roleNames: Record<string, string> = {
  proprietaria: "Proprietária",
  administrador: "Administrador",
  gerente: "Gerente",
  vendedor: "Vendedor",
  estoquista: "Estoquista",
  financeiro: "Financeiro",
  ourives: "Ourives",
  motoboy: "Motoboy",
};
export const groups = [
  {
    title: "Visão geral",
    items: [
      ["dashboard", "Dashboard", "painel.ler"],
      ["notificacoes", "Notificações", "painel.ler"],
    ],
  },
  {
    title: "Operação",
    items: [
      ["estoque", "Estoque", "estoque.ler"],
      ["movimentacoes", "Movimentações", "estoque.ler"],
      ["inventario", "Inventário", "inventario.contar"],
      ["manutencoes", "Manutenções", "os.ler"],
      ["entregas", "Entregas", "entrega.ler"],
      ["ourives", "Ourives"],
    ],
  },
  {
    title: "Comercial",
    items: [
      ["clientes", "Clientes"],
      ["vendas", "Vendas"],
      ["financeiro", "Financeiro"],
      ["fornecedores", "Fornecedores"],
      ["consignacoes", "Consignações"],
      ["garantias", "Garantias"],
      ["comissoes", "Comissões"],
      ["relatorios", "Relatórios"],
    ],
  },
  {
    title: "Administração",
    items: [
      ["seguranca", "Segurança", "seguranca.ler"],
      ["auditoria", "Auditoria", "auditoria.ler"],
      ["funcionarios", "Funcionários", "equipe.ler"],
      ["configuracoes", "Configurações", "empresa.ler"],
    ],
  },
];
export const catalog = groups.flatMap((group) => group.items);
export function canOpenModule(item: string[], permissions: string[]) {
  if (item[0] === "inventario")
    return (
      permissions.includes("estoque.ler") &&
      (permissions.includes("inventario.contar") ||
        permissions.includes("estoque.aprovar"))
    );
  return permissions.includes(item[2] || "painel.ler");
}
export const zones = [
  "America/Sao_Paulo",
  "America/Manaus",
  "America/Recife",
  "America/Rio_Branco",
  "America/Noronha",
] as const;
