import "server-only";
import { getPlaces, photoLinks } from "@/features/community/queries";
import { fetchAll } from "@/lib/supabase/all";
import { createClient } from "@/lib/supabase/server";
import type { Invited, Member } from "./people";

/** Everyone in the community, with the facts needed to decide about them. Row security shows this to its office only. */
export async function getPeople(community: string): Promise<{ members: Member[]; invites: Invited[] }> {
  const supabase = await createClient();
  const now = new Date().toISOString();
  const [places, rows, invites, jobs] = await Promise.all([
    getPlaces(community),
    fetchAll((from, to) =>
      supabase.from("memberships")
        .select("id, user_id, role, status, residency, location_id, lives_here, stay_ends_on, handles_sensitive, person:profiles!memberships_user_id_fkey(full_name, avatar_path), staff_categories(category_id)")
        .eq("community_id", community).neq("status", "declined").order("id").range(from, to)),
    fetchAll((from, to) =>
      supabase.from("invites").select("id, kind, invitee_name, role, residency, location_id, expires_at, category_ids, used_count, max_uses")
        .eq("community_id", community).is("revoked_at", null).gt("expires_at", now).order("id").range(from, to)),
    fetchAll((from, to) =>
      supabase.from("issues").select("id, assignee_id").eq("community_id", community).not("assignee_id", "is", null)
        .in("status", ["submitted", "acknowledged", "assigned", "in_progress", "on_hold", "reopened"]).order("id").range(from, to)),
  ]);
  const place = new Map(places.map((item) => [item.id, item]));
  const photos = await photoLinks(rows.map((row) => row.person?.avatar_path));
  const count = Map.groupBy(jobs, (job) => job.assignee_id);
  const members = rows.map((row): Member => ({
    id: row.id,
    userId: row.user_id,
    name: row.person?.full_name ?? "",
    photo: row.person?.avatar_path ? photos.get(row.person.avatar_path) : undefined,
    role: row.role,
    status: row.status,
    residency: row.residency,
    unitId: row.location_id,
    blockId: (row.location_id && place.get(row.location_id)?.blockId) || null,
    place: (row.location_id && place.get(row.location_id)?.label) || null,
    livesHere: row.lives_here,
    stayEndsOn: row.stay_ends_on,
    work: row.staff_categories.map((item) => item.category_id),
    handler: row.handles_sensitive,
    openJobs: count.get(row.user_id)?.length ?? 0,
  }));
  return {
    members: members.sort((a, b) => a.name.localeCompare(b.name)),
    invites: invites.filter((invite) => invite.used_count < invite.max_uses).map((invite) => ({
      id: invite.id,
      kind: invite.kind,
      name: invite.invitee_name,
      role: invite.role,
      residency: invite.residency,
      blockId: (invite.location_id && place.get(invite.location_id)?.blockId) || null,
      place: (invite.location_id && place.get(invite.location_id)?.label) || null,
      expiresAt: invite.expires_at,
      work: invite.category_ids,
      usedCount: invite.used_count,
    })),
  };
}

/** Today's date where the community is, not where the server is. */
export const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date());
