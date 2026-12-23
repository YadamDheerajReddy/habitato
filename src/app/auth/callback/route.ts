import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { insidePath, loginPath } from "@/lib/paths";
import { createClient } from "@/lib/supabase/server";

/** Google and confirmation emails come back here. */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const next = insidePath(params.get("next"));
  const supabase = await createClient();

  const code = params.get("code");
  const hash = params.get("token_hash");
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) redirect(next ?? "/start");
  } else if (hash) {
    const { error } = await supabase.auth.verifyOtp({ type: "email", token_hash: hash });
    if (!error) redirect(next ?? "/start");
  } else if (params.get("error") === "access_denied" && !params.has("error_code")) {
    // The person closed the Google window. Nothing went wrong, so say nothing.
    redirect(loginPath(next));
  }
  const back = loginPath(next);
  redirect(`${back}${back.includes("?") ? "&" : "?"}problem=link`);
}
