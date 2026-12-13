"use server";
import { authorized } from "@/lib/access";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Feedback } from "@/app/acesso/actions";
export async function stockAction(
  _: Feedback,
  form: FormData,
): Promise<Feedback> {
  const { db } = await authorized();
  const op = form.get("op"),
    req = form.get("req");
  if (!z.uuid().safeParse(req).success || typeof op !== "string")
    return { error: "Pedido inválido." };
  const d: Record<string, string | string[]> = {};
  for (const [key, value] of form) {
    if (
      typeof value === "string" &&
      !key.startsWith("$") &&
      !["op", "req"].includes(key)
    ) {
      if (value.length > 2000) return { error: "Campo muito longo." };
      d[key] = value.trim();
    }
  }
  if (op === "produto" || op === "entrada") {
    const photos = form
      .getAll("fotos")
      .filter((x): x is File => typeof x !== "string" && x.size > 0);
    if (photos.length > 3) return { error: "Selecione até três fotos JPEG." };
    d.fotos = [];
    for (const f of photos) {
      if (f.size > 250000) return { error: "Use JPEG de até 250 KB." };
      const bytes = Buffer.from(await f.arrayBuffer());
      if (bytes[0] !== 255 || bytes[1] !== 216 || bytes[2] !== 255)
        return { error: "Formato JPEG inválido." };
      d.fotos.push(bytes.toString("base64"));
    }
  }
  const { error } = await db.rpc("stock_command", { op, d, req });
  if (error)
    return {
      error:
        (
          {
            23505: "Identificador já utilizado.",
            23503: "Referência inexistente.",
            23514: "Valor fora do intervalo permitido.",
            P0002: "Registro ausente ou versão desatualizada.",
          } as Record<string, string>
        )[error.code] ||
        (error.code === "P0001"
          ? error.message
          : "Operação recusada. Confira os campos e as permissões."),
    };
  revalidatePath("/painel", "layout");
  return { message: "Operação registrada." };
}
