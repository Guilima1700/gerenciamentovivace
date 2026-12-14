import { z } from "zod";
import { database } from "@/lib/supabase";
import { makeReceipt, type Receipt } from "@/lib/service-receipt";
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params,
    headers = { "Cache-Control": "private, no-store" };
  if (!z.uuid().safeParse(id).success)
    return new Response(null, { status: 404, headers });
  const { data, error } = await (
    await database()
  ).rpc("service_receipt", { rid: id });
  if (error || !data) return new Response(null, { status: 404, headers });
  const bytes = await makeReceipt(data as Receipt, process.env.APP_ORIGIN!);
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="OS-${data.snapshot.numero}-${data.kind}.pdf"`,
    },
  });
}
