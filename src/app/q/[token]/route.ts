import { notFound, redirect } from "next/navigation";
import { loginPath } from "@/lib/paths";
import { getUserId } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

/** A sticker's QR code. Opens Report with the place filled in. */
export async function GET(_request: Request, { params }: RouteContext<"/q/[token]">) {
  const { token } = await params;
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  if (!(await getUserId())) redirect(loginPath(`/q/${token}`));
  const supabase = await createClient();
  // Row security answers only for members, so a stranger's scan finds nothing.
  const { data } = await supabase.from("locations").select("id, communities(slug)").eq("qr_token", token).maybeSingle();
  if (!data?.communities) redirect("/access/no-such-place");
  redirect(`/c/${data.communities.slug}/report?place=${data.id}`);
}
