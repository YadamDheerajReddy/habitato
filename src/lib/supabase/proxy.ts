import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { publicEnv } from "@/lib/env/public";
import { LAST_PLACE_COOKIE } from "@/lib/paths";
import type { Database } from "@/lib/supabase/database.types";

/** Refreshes the session cookie and passes extra request headers on to the page. */
export async function updateSession(request: NextRequest, extra: Record<string, string>) {
  const next = () => {
    const headers = new Headers(request.headers);
    for (const [key, value] of Object.entries(extra)) headers.set(key, value);
    return NextResponse.next({ request: { headers } });
  };
  let response = next();

  const supabase = createServerClient<Database>(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(items, headers) {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = next();
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers ?? {}).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );
  // Nothing may run between creating the client and this call.
  await supabase.auth.getClaims();

  // Remembers the community last opened, so signing in or opening Me leads back to it.
  const slug = request.nextUrl.pathname.match(/^\/c\/([a-z0-9-]{2,80})(?:\/|$)/)?.[1];
  if (slug) {
    const secure = request.nextUrl.protocol === "https:";
    response.cookies.set(LAST_PLACE_COOKIE, slug, { path: "/", maxAge: 31536000, sameSite: "lax", httpOnly: true, secure });
  }
  return response;
}
