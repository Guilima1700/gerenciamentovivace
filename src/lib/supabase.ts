import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { runtime } from "./runtime";

export async function database() {
  const { url, key, secure } = runtime();
  const jar = await cookies();
  return createServerClient(url, key, {
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure,
    },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (values) => {
        try {
          for (const { name, value, options } of values)
            jar.set(name, value, options);
        } catch {
          /* Server Components only read cookies. Proxy persists refreshes. */
        }
      },
    },
  });
}
