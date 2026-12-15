"use server";
import { authorized } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";

export async function deliveryAction(
  form: FormData,
): Promise<{ id?: string; error?: string }> {
  const { db } = await authorized();
  const req = z.uuid().safeParse(form.get("req"));
  const oid = form.get("oid");
  if (!req.success || (oid && !z.uuid().safeParse(oid).success))
    return { error: "Identificação de operação inválida." };
  const action = String(form.get("action"));
  const d: Record<string, unknown> = {};
  for (const [k, v] of form) {
    if (
      ["action", "oid", "expected", "req", "pecas"].includes(k) ||
      k.startsWith("$")
    )
      continue;
    if (typeof v === "string") {
      if (v.length > 4000) return { error: "Campo muito longo." };
      d[k] = v.trim();
    }
  }
  if (action === "solicitar" || action === "conferir") {
    d[action === "solicitar" ? "pecas" : "codigos"] = String(
      form.get("codigos") || "",
    )
      .split(/[\s,;]+/)
      .filter(Boolean);
  }
  if (action === "tentativa") d.pecas = form.getAll("pecas");
  if (action === "foto") {
    const file = form.get("foto");
    if (!(file instanceof File) || !file.size || file.size > 700000)
      return { error: "Envie uma fotografia de até 700 KB." };
    d.foto = Buffer.from(await file.arrayBuffer()).toString("base64");
  }
  const { data, error } = await db.rpc("delivery_command", {
    action,
    oid: oid || null,
    expected: form.has("expected") ? Number(form.get("expected")) : null,
    req: req.data,
    d,
  });
  if (error)
    return {
      error:
        (["P0001", "40001"].includes(error.code)
          ? error.message
          : (
              {
                "42501": "Sem permissão para esta operação.",
                "23505": "Peça ou solicitação já vinculada.",
                P0002: "Registro indisponível.",
              } as Record<string, string>
            )[error.code]) || "Confira os dados e a situação da entrega.",
    };
  revalidatePath("/painel/entregas");
  return { id: data };
}
