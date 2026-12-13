import { getCloudflareContext } from "@opennextjs/cloudflare";
import { z } from "zod";
import { database } from "@/lib/supabase";
export const dynamic = "force-dynamic";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ peca: string; hash: string }> },
) {
  const { peca, hash } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const missing = () => new Response(null, { status: 404, headers });
  if (!z.uuid().safeParse(peca).success || !/^[a-f0-9]{64}$/.test(hash))
    return missing();
  const db = await database();
  const { data, error } = await db.rpc("catalog_hashes", { p_piece: peca });
  if (error || !Array.isArray(data) || !data.includes(hash)) return missing();
  const { env } = await getCloudflareContext({ async: true });
  const object = await env.EVIDENCIAS.get(`catalogo/${hash}.jpg`);
  if (!object) return new Response(null, { status: 503, headers });
  return new Response(object.body, {
    headers: { ...headers, "Content-Type": "image/jpeg" },
  });
}
