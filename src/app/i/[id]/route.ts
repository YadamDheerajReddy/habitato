import { redirect } from "next/navigation";
import { z } from "zod";
import { findIssue } from "@/features/issues/queries";
import { loginPath } from "@/lib/paths";
import { getUserId } from "@/lib/session";

/** The short address used in messages. Leads to the issue, for those who may see it. */
export async function GET(_request: Request, { params }: RouteContext<"/i/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) redirect("/access/no-such-place");
  if (!(await getUserId())) redirect(loginPath(`/i/${id}`));
  const issue = await findIssue(id);
  redirect(issue ? `/c/${issue.slug}/issues/${issue.number}` : "/access/no-such-place");
}
