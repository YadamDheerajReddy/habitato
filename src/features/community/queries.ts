import "server-only";
import { cache } from "react";
import { fetchAll } from "@/lib/supabase/all";
import { createClient } from "@/lib/supabase/server";
import { arrangePlaces } from "./places";

export const getPlaces = cache(async (community: string) => {
  const supabase = await createClient();
  return arrangePlaces(await fetchAll((from, to) =>
    supabase.from("locations").select("id, parent_id, kind, name, sort_order, is_gate, qr_token").eq("community_id", community).order("id").range(from, to)));
});

export const getCategories = cache(async (community: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("categories")
    .select("id, key, name, icon, default_priority, is_sensitive, default_assignee_id, is_active").eq("community_id", community).order("sort_order");
  if (error) throw new Error("Could not read the categories");
  return data;
});
export type Category = Awaited<ReturnType<typeof getCategories>>[number];

/** Links to private photos. Each works for an hour. */
export async function photoLinks(paths: (string | null | undefined)[]) {
  const wanted = [...new Set(paths.filter((path): path is string => !!path))];
  const links = new Map<string, string>();
  if (wanted.length === 0) return links;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("avatars").createSignedUrls(wanted, 3600);
  for (const item of data ?? []) if (item.path && item.signedUrl) links.set(item.path, item.signedUrl);
  return links;
}

/** Everyone who is not a resident: the people who can be given work or trust. */
export async function getTeam(community: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("memberships")
    .select("id, user_id, role, handles_sensitive, person:profiles!memberships_user_id_fkey(full_name)")
    .eq("community_id", community).eq("status", "active").neq("role", "resident");
  if (error) throw new Error("Could not read the team");
  return data
    .map((row) => ({ memberId: row.id, userId: row.user_id, role: row.role, handler: row.handles_sensitive, name: row.person?.full_name ?? "" }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
