import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
if (process.env.VIVACE_ENV && process.env.VIVACE_ENV !== "development")
  throw new Error("Comando de desenvolvimento exclusivo do laboratório.");
const key = parseEnv(readFileSync(".local/stack.env", "utf8")).ANON_KEY;
if (!key) throw new Error("Execute npm run local:setup.");
Object.assign(process.env, {
  VIVACE_ENV: "development",
  APP_ORIGIN: "http://127.0.0.1:3000",
  SUPABASE_URL: "http://127.0.0.1:56421",
  SUPABASE_PUBLISHABLE_KEY: key,
});
