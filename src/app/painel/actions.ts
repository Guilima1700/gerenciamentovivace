"use server";
import { authorized } from "@/lib/access";
import { settings } from "@/lib/validation";
import { revalidatePath } from "next/cache";
import type { Feedback } from "@/app/acesso/actions";
import { z } from "zod";
export async function saveSettings(
  _: Feedback,
  form: FormData,
): Promise<Feedback> {
  const { db, permissions } = await authorized();
  if (!permissions.includes("empresa.editar"))
    return { error: "Acesso negado." };
  const result = settings.safeParse(Object.fromEntries(form));
  if (!result.success) return { error: "Confira o nome e o fuso horário." };
  const { name, timezone, version, request } = result.data;
  const { error } = await db.rpc("save_company", {
    p_name: name,
    p_timezone: timezone,
    p_version: version,
    p_request: request,
  });
  if (error)
    return {
      error:
        error.code === "40001"
          ? "Outra pessoa alterou as configurações. Recarregue a página antes de salvar."
          : "Não foi possível salvar as configurações.",
    };
  revalidatePath("/painel", "layout");
  return { message: "Configurações salvas e registradas na auditoria." };
}
const choice = z
  .enum(["herdar", "permitir", "negar"])
  .transform((v) => (v === "herdar" ? null : v === "permitir"));
export async function setStaffAccess(
  _: Feedback,
  form: FormData,
): Promise<Feedback> {
  const schema = z.object({
    user: z.uuid(),
    code: z.string().min(1).max(64),
    allowed: choice,
    expected: choice,
    request: z.uuid(),
  });
  const input = schema.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Dados de permissão inválidos." };
  const { db, permissions } = await authorized();
  if (!permissions.includes("equipe.permissoes"))
    return { error: "Acesso negado." };
  const { user, code, allowed, expected, request } = input.data;
  const { error } = await db.rpc("set_staff_access", {
    p_user: user,
    p_code: code,
    p_allowed: allowed,
    p_expected: expected,
    p_request: request,
  });
  if (error)
    return {
      error:
        error.code === "40001"
          ? "Permissão alterada em outra sessão. Recarregue a página."
          : "Não foi possível aplicar a permissão.",
    };
  revalidatePath("/painel/funcionarios/" + user);
  return { message: "Permissão registrada." };
}
