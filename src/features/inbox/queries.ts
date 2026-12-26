import "server-only";
import { createClient } from "@/lib/supabase/server";

const PAGE = 30;
export type Notice = { id: string; title: string; href: string; at: string; unread: boolean };

/** Newest first. Row security shows only your own, and only while you may still open the issue. */
export async function getInbox(after?: string): Promise<{ notices: Notice[]; next: string | null }> {
  const supabase = await createClient();
  let query = supabase.from("notifications")
    .select("id, created_at, title, url, read_at, issue:issues(number, visibility, community:communities(slug))")
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(PAGE + 1);
  const [before, beforeId] = after?.split("_") ?? [];
  if (before && beforeId) query = query.or(`created_at.lt."${before}",and(created_at.eq."${before}",id.lt.${beforeId})`);
  const { data, error } = await query;
  if (error) throw new Error("Could not read the inbox");
  const rows = data.slice(0, PAGE);
  const last = rows.at(-1);
  return {
    notices: rows.map(({ id, title, url, created_at, read_at, issue }) => ({
      id, title, at: created_at, unread: !read_at,
      // Straight to the issue. The short address is for messages that leave the app.
      href: issue?.community && issue.visibility !== "sensitive" ? `/c/${issue.community.slug}/issues/${issue.number}` : url,
    })),
    next: data.length > PAGE && last ? `${last.created_at}_${last.id}` : null,
  };
}

/** How many are unread, in all or about one issue. Never stops a page from showing. */
export async function countUnread(issue?: string): Promise<number> {
  const supabase = await createClient();
  let query = supabase.from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
  if (issue) query = query.eq("issue_id", issue);
  return (await query).count ?? 0;
}
