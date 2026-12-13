import { defineConfig } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
const lab = parseEnv(readFileSync(".local/stack.env", "utf8"));
if (!lab.ANON_KEY) throw new Error("Laboratório Vivace ausente.");
// A failed login or MFA test can leave sensitive fields on the page.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = "1";
export default defineConfig({
  testDir: "tests/e2e",
  workers: 1,
  fullyParallel: false,
  timeout: 60000,
  use: {
    baseURL: "http://127.0.0.1:3049",
    channel:
      process.env.PLAYWRIGHT_CHANNEL ||
      (process.platform === "win32" ? "chrome" : undefined),
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    env: {
      VIVACE_ENV: "development",
      SUPABASE_URL: "http://127.0.0.1:56421",
      APP_ORIGIN: "http://127.0.0.1:3000",
      SUPABASE_PUBLISHABLE_KEY: lab.ANON_KEY,
    },
    command: "npm run start -- --hostname 127.0.0.1 --port 3049",
    url: "http://127.0.0.1:3049/acesso",
    reuseExistingServer: false,
    timeout: 90000,
  },
});
