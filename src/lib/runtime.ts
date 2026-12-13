type Settings = Partial<
  Record<
    | "VIVACE_ENV"
    | "APP_ORIGIN"
    | "SUPABASE_URL"
    | "SUPABASE_PUBLISHABLE_KEY"
    | "SUPABASE_PROJECT_REF",
    string
  >
>;
export function runtime(env: Settings = process.env as Settings) {
  const stage = env.VIVACE_ENV || "development";
  const url = env.SUPABASE_URL,
    origin = env.APP_ORIGIN,
    key = env.SUPABASE_PUBLISHABLE_KEY;
  const invalid = () => {
    throw new Error("Configuração de ambiente Vivace inválida.");
  };
  if (!url || !origin || !key)
    throw new Error("Configuração de acesso incompleta.");
  if (stage === "development") {
    if (
      url !== "http://127.0.0.1:56421" ||
      !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
    )
      invalid();
    let role;
    try {
      role = JSON.parse(
        atob(key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")),
      ).role;
    } catch {
      invalid();
    }
    if (role !== "anon") invalid();
  } else {
    if (
      !["staging", "production"].includes(stage) ||
      !/^[a-z0-9]{20}$/.test(env.SUPABASE_PROJECT_REF || "") ||
      url !== `https://${env.SUPABASE_PROJECT_REF}.supabase.co` ||
      !/^sb_publishable_[\w-]+$/.test(key) ||
      !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(origin) ||
      /\.localhost$|\.local$|\.internal$|\.\d+$/.test(origin)
    )
      invalid();
  }
  return { url, origin, key, secure: stage !== "development" };
}
