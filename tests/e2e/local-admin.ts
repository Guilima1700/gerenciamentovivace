import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
export function localAdmin() {
  const key = readFileSync(".local/stack.env", "utf8")
    .match(/^SERVICE_ROLE_KEY=(.+)$/m)?.[1]
    ?.trim();
  if (!key) throw new Error("Chave de teste local ausente.");
  return createClient("http://127.0.0.1:56421", key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
