"use client";
import { useActionState } from "react";
import { setStaffAccess } from "@/app/painel/actions";
import { Notice } from "./forms";
export const labels: Record<string, string> = {
  "painel.ler": "Acessar o dashboard",
  "empresa.ler": "Consultar dados da empresa",
  "empresa.editar": "Alterar dados da empresa",
  "seguranca.ler": "Consultar sessões",
  "auditoria.ler": "Consultar auditoria",
  "equipe.ler": "Consultar funcionários",
  "estoque.ler": "Consultar catálogo, peças e custódia",
  "estoque.cadastrar": "Cadastrar produtos, locais e entradas",
  "estoque.mover": "Movimentar peças e solicitar saídas",
  "estoque.aprovar": "Autorizar saídas e ajustes de inventário",
  "inventario.contar": "Abrir, conferir e encerrar inventários",
};
export function StaffAccess({
  user,
  code,
  inherited,
  override,
  request,
}: {
  user: string;
  code: string;
  inherited: boolean;
  override: boolean | null;
  request: string;
}) {
  const [state, submit, pending] = useActionState(setStaffAccess, {});
  const current =
    override === null ? "herdar" : override ? "permitir" : "negar";
  return (
    <form action={submit} className="access-row">
      <div>
        <strong>{labels[code] || code}</strong>
        <small>Perfil de origem · {inherited ? "Permitido" : "Negado"}</small>
      </div>
      <input type="hidden" name="user" value={user} />
      <input type="hidden" name="code" value={code} />
      <input type="hidden" name="expected" value={current} />
      <input type="hidden" name="request" value={request} />
      <select
        aria-label={"Permissão: " + (labels[code] || code)}
        name="allowed"
        defaultValue={current}
      >
        <option value="herdar">Usar perfil</option>
        <option value="permitir">Permitir</option>
        <option value="negar">Negar</option>
      </select>
      <button className="secondary" disabled={pending}>
        Salvar
      </button>
      <Notice state={state} />
    </form>
  );
}
