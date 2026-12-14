import { database } from "@/lib/supabase";
import { z } from "zod";
import { runtime } from "@/lib/runtime";
const command = z.object({
  action: z.string().max(24),
  oid: z.uuid().nullable(),
  expected: z.number().int().positive().nullable(),
  req: z.uuid(),
  d: z.record(z.string(), z.unknown()),
});
async function limited(request: Request, max: number) {
  const reader = request.body?.getReader();
  if (!reader || Number(request.headers.get("content-length") || 0) > max)
    throw new Error();
  const chunks: Uint8Array[] = [];
  let n = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > max) {
      await reader.cancel();
      throw new Error();
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
export async function POST(request: Request) {
  const json = (body: unknown, status = 200) =>
    Response.json(body, {
      status,
      headers: { "Cache-Control": "private, no-store" },
    });
  const config = runtime(),
    origin = request.headers.get("origin");
  const localOrigin =
    !config.secure &&
    /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin || "") &&
    origin === "http://" + request.headers.get("host");
  if (origin !== config.origin && !localOrigin)
    return json({ erro: "Origem inválida." }, 403);
  const db = await database();
  const { data: user } = await db.auth.getUser();
  if (!user.user) return json({ erro: "Sessão expirada." }, 401);
  let input;
  try {
    const type = request.headers.get("content-type") || "";
    if (type.startsWith("multipart/form-data")) {
      const bytes = await limited(request, 4500000);
      const f = await new Response(new Uint8Array(bytes), {
        headers: { "Content-Type": type },
      }).formData();
      input = command.parse(JSON.parse(String(f.get("comando"))));
      if (input.action !== "foto") throw new Error();
      for (const k of ["foto", "miniatura"]) {
        const file = f.get(k);
        if (
          !(file instanceof File) ||
          file.size > (k === "foto" ? 4194304 : 131072)
        )
          throw new Error();
        input.d[k] = Buffer.from(await file.arrayBuffer()).toString("base64");
      }
    } else {
      input = command.parse(
        JSON.parse((await limited(request, 160000)).toString("utf8")),
      );
      if (input.action === "foto") throw new Error();
    }
  } catch {
    return json({ erro: "Dados inválidos ou arquivo acima do limite." }, 400);
  }
  const { data, error } = await db.rpc("service_command", input);
  if (error)
    return json(
      {
        erro: ["P0001", "40001"].includes(error.code)
          ? error.message
          : error.code === "42501"
            ? "Ação não autorizada."
            : "Confira os campos e a situação da ordem.",
      },
      error.code === "42501" ? 403 : 409,
    );
  return json({ id: data });
}
