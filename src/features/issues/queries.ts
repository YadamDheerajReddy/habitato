import "server-only";
import { cache } from "react";
import { z } from "zod";
import { fetchAll } from "@/lib/supabase/all";
import { createClient } from "@/lib/supabase/server";
import type { MyPlace } from "@/lib/session";
import type { Filters, IssueState } from "./schema";
import { issueCode } from "./text";
import { actionsFor, byUrgency, type Hat, type Move, type WorkIssue, type Worker } from "./work";

const PAGE = 25;
/** Links to photos work for ten minutes (document 02, section 6). */
const LINK_SECONDS = 600;

export const getCommunity = cache(async (id: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("communities").select("prefix, timezone, safe_contacts").eq("id", id).single();
  if (error) throw new Error("Could not read the community");
  const contacts = z.array(z.object({ name: z.string(), phone: z.string().catch("") })).catch([]).parse(data.safe_contacts);
  return { prefix: data.prefix, timezone: data.timezone, contacts };
});

/** Row security picks the rows. Nothing here may be the only thing hiding an issue. */
export async function listIssues(community: string, filters: Omit<Partial<Filters>, "state"> & { state?: IssueState | "lit" }, whose: "all" | "reported" | "supported" = "all") {
  const supabase = await createClient();
  const [before, beforeId] = filters.after?.split("_") ?? [];
  const { data, error } = await supabase.rpc("list_issues", {
    p_community: community, p_state: filters.state ?? "all", p_whose: whose, p_block: filters.block, p_category: filters.category,
    p_search: filters.q || undefined, p_before: before, p_before_id: beforeId, p_limit: PAGE + 1,
    // Reads are tried again after a short failure. What someone searches for must not be in an address, so that is sent the other way.
  }, { get: !filters.q });
  if (error) throw new Error("Could not read the issues");
  const issues = data.slice(0, PAGE);
  const last = issues.at(-1);
  return { issues, next: data.length > PAGE && last ? `${last.created_at.replace("+00:00", "Z")}_${last.id}` : null };
}
export type ListedIssue = Awaited<ReturnType<typeof listIssues>>["issues"][number];

/** One issue with its photos and history, or null when it does not exist for this person. */
export async function getIssue(community: string, number: number, userId: string) {
  const supabase = await createClient();
  const { data: issue, error } = await supabase.from("issues")
    .select(`id, number, created_at, title, description, status, visibility, priority, is_anonymous, location_id, assignee_id, merged_into_id,
      sla_started_at, ack_due_at, resolve_due_at, on_hold_since, acknowledged_at, resolved_at, closed_at, supporter_count,
      category_id, category:categories!issues_community_id_category_id_fkey(name, icon)`)
    // Sensitive reports open in the Safe Desk only, which arrives in Phase 8.
    .eq("community_id", community).eq("number", number).neq("visibility", "sensitive").maybeSingle();
  if (error) throw new Error("Could not read the issue");
  if (!issue) return null;

  const [events, attachments, mine, support, reporter, merged, comments, rating] = await Promise.all([
    supabase.from("issue_events").select("id, seq, type, from_status, to_status, actor_id, actor_label, note, data, created_at").eq("issue_id", issue.id).order("seq", { ascending: false }),
    supabase.from("attachments").select("id, kind, storage_path, thumb_path, width, height").eq("issue_id", issue.id).order("created_at"),
    supabase.from("issue_reporters").select("issue_id", { count: "exact", head: true }).eq("issue_id", issue.id).eq("reporter_id", userId),
    supabase.from("issue_supporters").select("issue_id", { count: "exact", head: true }).eq("issue_id", issue.id).eq("user_id", userId),
    // For an anonymous report the database gives this row to the reporter alone, so it is not even asked for.
    issue.is_anonymous ? null : supabase.from("issue_reporters").select("reporter_id").eq("issue_id", issue.id).maybeSingle(),
    issue.merged_into_id ? supabase.from("issues").select("number").eq("id", issue.merged_into_id).maybeSingle() : null,
    // Row security leaves internal notes out for anyone who may not read them.
    supabase.from("comments").select("id, created_at, author_id, is_reporter, is_internal, body").eq("issue_id", issue.id).order("created_at").order("id"),
    supabase.from("issue_ratings").select("rating, feedback").eq("issue_id", issue.id).maybeSingle(),
  ]);
  if (events.error || attachments.error || mine.error || support.error || comments.error || rating.error) throw new Error("Could not read the issue's history");

  const assignees = events.data.map((event) => z.object({ assignee: z.uuid() }).safeParse(event.data).data?.assignee);
  const ids = [...new Set([userId, issue.assignee_id, reporter?.data?.reporter_id, ...assignees, ...events.data.map((event) => event.actor_id), ...comments.data.map((comment) => comment.author_id)].filter((id) => !!id))] as string[];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const names = new Map(people?.map((person) => [person.id, person.full_name]));

  const paths = attachments.data.flatMap((photo) => [photo.thumb_path, photo.storage_path]);
  const { data: links } = paths.length ? await supabase.storage.from("issue-photos").createSignedUrls(paths, LINK_SECONDS) : { data: [] };
  const linkFor = new Map(links?.map((link) => [link.path, link.error ? null : link.signedUrl]));

  return {
    issue,
    isMine: (mine.count ?? 0) > 0,
    supported: (support.count ?? 0) > 0,
    mergedInto: merged?.data?.number ?? null,
    owner: issue.assignee_id ? (names.get(issue.assignee_id) ?? null) : null,
    me: names.get(userId) ?? "",
    /** A declined report can be appealed once. */
    appealed: events.data.some((event) => event.from_status === "declined" && event.to_status === "reopened"),
    /** Only what the screen shows leaves the server: names, never ids. */
    history: events.data.map((event, index) => ({
      seq: event.seq, type: event.type, to: event.to_status, label: event.actor_label, note: event.note, at: event.created_at, data: event.data,
      actor: event.actor_id ? (names.get(event.actor_id) ?? null) : null,
      assignee: assignees[index] ? (names.get(assignees[index]) ?? null) : null,
    })),
    comments: comments.data.map((comment) => ({
      id: comment.id, at: comment.created_at, body: comment.body, internal: comment.is_internal, reporter: comment.is_reporter,
      author: comment.author_id ? (names.get(comment.author_id) ?? null) : null,
    })),
    rating: rating.data,
    photos: attachments.data.flatMap(({ id, kind, thumb_path, storage_path, width, height }) => {
      const thumb = linkFor.get(thumb_path);
      const full = linkFor.get(storage_path);
      return thumb && full ? [{ id, kind, thumb, full, width, height }] : [];
    }),
  };
}
export type IssuePage = NonNullable<Awaited<ReturnType<typeof getIssue>>>;

/** Finds an issue by id, for links inside messages. */
export async function findIssue(id: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("issues").select("number, visibility, communities(slug)").eq("id", id).maybeSingle();
  return data?.communities ? { number: data.number, slug: data.communities.slug } : null;
}

/** The person's own flat or room, if they have one. */
export async function getHome(member: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("memberships").select("location_id").eq("id", member).maybeSingle();
  return data?.location_id ?? null;
}

/** The allowed moves, from the database, so the buttons and the rules cannot drift apart. */
export const getMoves = cache(async (): Promise<Move[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase.from("status_transitions").select("from_status, to_status, actor");
  if (error) throw new Error("Could not read the allowed moves");
  return data.map((row) => ({ from: row.from_status, to: row.to_status, actor: row.actor }));
});

export const managesIssues = (role: MyPlace["role"]) => role === "manager" || role === "admin";

/** Minutes to fix, for each priority: the priority box says what the new deadline would be. */
export async function getFixMinutes(community: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("sla_policies").select("priority, resolve_minutes").eq("community_id", community);
  if (error) throw new Error("Could not read the deadlines");
  return Object.fromEntries(data.map((row) => [row.priority, row.resolve_minutes])) as Record<WorkIssue["priority"], number>;
}

/** Everyone who can be given an issue, the work they handle, and how many open jobs they have. */
export async function getWorkers(community: string): Promise<Worker[]> {
  const supabase = await createClient();
  const [team, jobs] = await Promise.all([
    supabase.from("memberships").select("user_id, role, person:profiles!memberships_user_id_fkey(full_name), staff_categories(category_id)")
      .eq("community_id", community).eq("status", "active").not("role", "in", "(resident,guard)"),
    fetchAll((from, to) => supabase.from("issues").select("id, assignee_id").eq("community_id", community).not("assignee_id", "is", null)
      .in("status", ["submitted", "acknowledged", "assigned", "in_progress", "on_hold", "reopened"]).order("id").range(from, to)),
  ]);
  if (team.error) throw new Error("Could not read the team");
  const count = Map.groupBy(jobs, (job) => job.assignee_id);
  return team.data.map((row) => ({
    id: row.user_id, name: row.person?.full_name ?? "", role: row.role, work: row.staff_categories.map((item) => item.category_id), jobs: count.get(row.user_id)?.length ?? 0,
  }));
}

export type WorkCard = WorkIssue & {
  placeId: string | null; description: string; dueAt: string; replyBy: string | null; heldSince: string | null; supporters: number;
};
/** One screen of work. Past this, the most urgent are shown and the screen says so. */
export const CARD_LIMIT = 200;

/** Open issues and those waiting for the reporter: the whole community's for the board, one person's for Jobs. */
export async function getWork(place: MyPlace, userId: string, whose: "everyone" | "mine") {
  const supabase = await createClient();
  const now = new Date();
  let wanted = supabase.from("issues")
    .select(`id, number, title, description, status, priority, category_id, location_id, assignee_id, sla_started_at, ack_due_at, resolve_due_at, on_hold_since,
      acknowledged_at, supporter_count, category:categories!issues_community_id_category_id_fkey(name)`, { count: "exact" })
    .eq("community_id", place.community_id).neq("visibility", "sensitive")
    .in("status", ["submitted", "acknowledged", "assigned", "in_progress", "on_hold", "reopened", "resolved"]);
  if (whose === "mine") wanted = wanted.eq("assignee_id", userId);
  const [issues, own, moves, community] = await Promise.all([
    wanted.order("resolve_due_at").order("id").limit(CARD_LIMIT),
    supabase.from("issue_reporters").select("issue_id, issues!inner(community_id, status)").eq("reporter_id", userId)
      .eq("issues.community_id", place.community_id).not("issues.status", "in", "(closed,declined,merged,withdrawn)"),
    getMoves(), getCommunity(place.community_id),
  ]);
  if (issues.error || own.error) throw new Error("Could not read the work");
  const mine = new Set(own.data.map((row) => row.issue_id));
  const people = [...new Set(issues.data.map((issue) => issue.assignee_id).filter((id) => !!id))] as string[];
  const { data: profiles } = people.length ? await supabase.from("profiles").select("id, full_name").in("id", people) : { data: [] };
  const names = new Map(profiles?.map((person) => [person.id, person.full_name]));
  const cards = issues.data.map((issue): WorkCard => {
    const hats: Hat[] = [];
    if (mine.has(issue.id)) hats.push("reporter");
    if (issue.assignee_id === userId) hats.push("assignee");
    if (managesIssues(place.role)) hats.push("manager");
    return {
      id: issue.id, number: issue.number, code: issueCode(community.prefix, issue.number), title: issue.title, description: issue.description,
      status: issue.status, priority: issue.priority, category: issue.category_id, categoryName: issue.category?.name ?? "",
      assignee: issue.assignee_id, assigneeName: issue.assignee_id ? (names.get(issue.assignee_id) ?? null) : null,
      startedAt: issue.sla_started_at, dueAt: issue.resolve_due_at, replyBy: issue.acknowledged_at ? null : issue.ack_due_at,
      heldSince: issue.on_hold_since, placeId: issue.location_id, supporters: issue.supporter_count,
      actions: actionsFor({ status: issue.status, assignee: issue.assignee_id }, hats, moves, now),
    };
  });
  return { cards: cards.sort(byUrgency), total: issues.count ?? cards.length, now, timezone: community.timezone };
}

/** The highest warning sent about an issue, if any: who was told, and when. */
export async function getWarning(issue: string) {
  const supabase = await createClient();
  const { data } = await supabase.from("escalations").select("level, created_at").eq("issue_id", issue).order("created_at", { ascending: false }).limit(1).maybeSingle();
  return data;
}
