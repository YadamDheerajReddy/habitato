import type { NextRequest } from "next/server";
import { publicEnv } from "@/lib/env/public";
import { buildCsp } from "@/lib/security/csp";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp({
    nonce,
    supabaseUrl: publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    appUrl: publicEnv.NEXT_PUBLIC_APP_URL,
    isDev: process.env.NODE_ENV === "development",
  });
  const response = await updateSession(request, {
    "x-nonce": nonce,
    "Content-Security-Policy": csp,
  });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|api/health|favicon.ico|icon.svg|apple-icon.png|.*\\.(?:png|svg|webp|woff2)$).*)",
  ],
};
