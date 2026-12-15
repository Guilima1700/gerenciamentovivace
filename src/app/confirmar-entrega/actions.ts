"use server";
import { createClient } from "@supabase/supabase-js";
import { runtime } from "@/lib/runtime";
export async function customerReceipt(
  token: string,
  receiver: string | null,
): Promise<{ numero: number; pecas?: string[]; confirmada?: boolean } | null> {
  if (
    !/^[0-9a-f]{64}$/.test(token) ||
    (receiver !== null && (receiver.trim().length < 2 || receiver.length > 120))
  )
    return null;
  const { url, key } = runtime();
  const client = createClient(url!, key!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
  const { data, error } = await client.rpc("delivery_customer", {
    token,
    receiver,
  });
  if (error) throw new Error("Não foi possível consultar a confirmação.");
  return data;
}
