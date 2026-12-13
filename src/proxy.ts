import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { runtime } from "./lib/runtime";
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key, secure } = runtime();
  if (
    url &&
    key &&
    request.cookies.getAll().some((c) => c.name.startsWith("sb-"))
  ) {
    const client = createServerClient(url, key, {
      cookieOptions: {
        httpOnly: true,
        sameSite: "lax",
        secure,
      },
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(values) {
          for (const { name, value } of values)
            request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of values)
            response.cookies.set(name, value, options);
        },
      },
    });
    await client.auth.getUser();
  }
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/", "/painel/:path*", "/acesso/:path*", "/auth/:path*"],
};
