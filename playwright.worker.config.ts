import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "tests",
  testMatch: ["**/worker/*.spec.mjs", "**/e2e/service.spec.ts", "**/e2e/delivery.spec.ts"],
  workers: 1,
  timeout: 90000,
  use: {
    baseURL: "http://127.0.0.1:3051",
    channel: process.platform === "win32" ? "chrome" : undefined,
    trace: "off",
    screenshot: "off",
    video: "off",
  },
  webServer: {
    command:
      "node --import ./scripts/local-runtime.mjs node_modules/wrangler/bin/wrangler.js dev --local --env-file .local/worker-test.env --ip 127.0.0.1 --port 3051 --log-level error",
    url: "http://127.0.0.1:3051/acesso",
    timeout: 120000,
    reuseExistingServer: false,
    stdout: "ignore",
    stderr: "ignore",
  },
});
