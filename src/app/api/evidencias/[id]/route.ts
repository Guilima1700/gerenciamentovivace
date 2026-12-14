import { z } from "zod";
import { database } from "@/lib/supabase";
import { getCloudflareContext } from "@opennextjs/cloudflare";
export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };
  const deny = () => new Response(null, { status: 404, headers });
  if (!z.uuid().safeParse(id).success) return deny();
  const db = await database(),
    url = new URL(req.url);
  if (!url.searchParams.has("sig")) {
    const { data, error } = await db.rpc("service_image_ticket", { eid: id });
    if (error || !data) return deny();
    url.search = new URLSearchParams({
      exp: String(data.exp),
      sig: data.sig,
    }).toString();
    return new Response(null, {
      status: 307,
      headers: { ...headers, Location: url.pathname + url.search },
    });
  }
  const exp = Number(url.searchParams.get("exp")),
    sig = url.searchParams.get("sig");
  if (!Number.isSafeInteger(exp) || !sig || !/^[0-9a-f]{64}$/.test(sig))
    return deny();
  const { data, error } = await db.rpc("service_image", {
    eid: id,
    expires: exp,
    signature: sig,
  });
  if (error || !data) return deny();
  let bytes: Uint8Array<ArrayBuffer>;
  if (data.body) {
    bytes = Uint8Array.from(Buffer.from(data.body, "base64"));
  } else {
    const { env } = await getCloudflareContext({ async: true });
    const obj = await env.EVIDENCIAS.get(data.key);
    if (!obj) return new Response(null, { status: 503, headers });
    bytes = new Uint8Array(await new Response(obj.body).arrayBuffer());
  }
  if (
    Buffer.from(await crypto.subtle.digest("SHA-256", bytes)).toString(
      "hex",
    ) !== data.hash
  )
    return new Response(null, { status: 503, headers });
  return new Response(bytes, {
    headers: { ...headers, "Content-Type": data.mime },
  });
}
