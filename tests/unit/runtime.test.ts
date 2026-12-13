import { expect, it } from "vitest";
import { runtime } from "../../src/lib/runtime";
const ref = "abcdefghijabcdefghij";
const cloud = {
  VIVACE_ENV: "staging",
  APP_ORIGIN: "https://hml.example.com",
  SUPABASE_PROJECT_REF: ref,
  SUPABASE_URL: `https://${ref}.supabase.co`,
  SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example",
};
it("exige HTTPS, projeto esperado e chave publicável na nuvem", () => {
  expect(runtime(cloud).secure).toBe(true);
  for (const bad of [
    { APP_ORIGIN: "http://localhost:3000" },
    { SUPABASE_PROJECT_REF: "wrong" },
    { SUPABASE_PUBLISHABLE_KEY: "sb_secret_example" },
    { VIVACE_ENV: "development" },
  ])
    expect(() => runtime({ ...cloud, ...bad })).toThrow();
});
