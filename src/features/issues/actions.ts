"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { act, done } from "@/lib/action";
import { failure, type Failure, type Result } from "@/lib/result";
import { createClient } from "@/lib/supabase/server";
import { whenText } from "@/lib/time/when";
import { t } from "@/lib/i18n";
import { getPlaces } from "@/features/community/queries";
import { actorText, entryText } from "./history";
import { assignSchema, commentSchema, findSchema, issueSchema, moveSchema, photoSchema, prioritySchema, ratingSchema, reportSchema, type ReportInput } from "./schema";
import { issueCode, splitReport } from "./text";

const answerSchema = z.object({
  id: z.uuid(), number: z.number(), code: z.string(), assignee_id: z.uuid().nullable(), ack_due_at: z.string(),
});

export async function reportIssue(input: ReportInput) {
  return act(reportSchema, input, async ({ community, clientId, text, place, category, priority, visibility, anonymous }, supabase) => {
    // The Safe Desk opens in Phase 8. Until then no screen may take a sensitive report.
    const { data: kind } = await supabase.from("categories").select("is_sensitive, communities(timezone)").eq("id", category).eq("community_id", community).maybeSingle();
    if (!kind || kind.is_sensitive) return { ok: false, code: "INVALID_INPUT", field: "category_id" };
    const { title, description } = splitReport(text);
    const { data, error } = await supabase.rpc("create_issue", {
      p_community: community, p_client_id: clientId, p_title: title, p_description: description, p_location: place,
      p_category: category, p_priority: priority, p_visibility: visibility, p_anonymous: anonymous,
    });
    if (error) return failure(error);
    const issue = answerSchema.parse(data);
    const { data: owner } = issue.assignee_id
      ? await supabase.from("profiles").select("full_name").eq("id", issue.assignee_id).maybeSingle()
      : { data: null };
    return {
      ok: true,
      data: {
        id: issue.id, number: issue.number, code: issue.code, owner: owner?.full_name ?? null,
        reply: whenText(new Date(issue.ack_due_at), new Date(), kind.communities?.timezone ?? "Asia/Kolkata", t),
      },
    };
  });
}

export async function attachPhoto(input: z.input<typeof photoSchema>) {
  return act(photoSchema, input, async ({ issue, kind, photo, thumb, mime, bytes, width, height }, supabase) =>
    done(await supabase.rpc("add_attachment", {
      p_issue: issue, p_kind: kind, p_path: photo, p_thumb_path: thumb, p_mime: mime, p_bytes: bytes, p_width: width, p_height: height,
    })));
}

export async function toggleSupport(input: z.input<typeof issueSchema>) {
  return act(issueSchema, input, async ({ issue }, supabase) => {
    const { data, error } = await supabase.rpc("toggle_support", { p_issue: issue });
    if (error) return failure(error);
    return { ok: true, data: z.object({ supported: z.boolean(), count: z.number() }).parse(data) };
  });
}

type Client = Awaited<ReturnType<typeof createClient>>;
const CHANGES = ["status_changed", "assigned", "priority_changed", "merged"] as const;

/** When someone else was first: who it was, and what they changed (document 05, section 6). */
async function explain(supabase: Client, issue: string, userId: string, refused: Failure): Promise<Failure> {
  if (refused.code !== "ILLEGAL_TRANSITION" || refused.field !== "changed") return refused;
  const { data } = await supabase.from("issue_events").select("seq, type, to_status, actor_id, actor_label, note, data, created_at, issues(communities(type))")
    .eq("issue_id", issue).in("type", CHANGES).order("seq", { ascending: false }).limit(1).maybeSingle();
  if (!data) return refused;
  // The first answer was lost on the way, and this is the second try.
  if (data.actor_id === userId) return { ...refused, detail: t("work.alreadyDone") };
  const assignee = z.object({ assignee: z.uuid() }).safeParse(data.data).data?.assignee;
  const ids = [data.actor_id, assignee].filter((id) => !!id) as string[];
  const { data: people } = ids.length ? await supabase.from("profiles").select("id, full_name").in("id", ids) : { data: [] };
  const name = (id?: string | null) => people?.find((person) => person.id === id)?.full_name ?? null;
  const entry = { seq: data.seq, type: data.type, to: data.to_status, label: data.actor_label, note: data.note, at: data.created_at, data: data.data, actor: name(data.actor_id), assignee: name(assignee) };
  return { ...refused, detail: t("work.changedFirst", { who: actorText(entry, data.issues?.communities?.type ?? "gated_community"), what: entryText(entry) }) };
}

/** Either way the screen loads the newest version: with this change in it, or with someone else's. */
async function settle(supabase: Client, issue: string, userId: string, answer: Parameters<typeof done>[0]): Promise<Result> {
  const result = done(answer);
  refresh();
  return result.ok ? result : explain(supabase, issue, userId, result);
}

export async function moveIssue(input: z.input<typeof moveSchema>) {
  return act(moveSchema, input, async ({ issue, to, note, noPhoto, seen }, supabase, userId) => {
    let words = note;
    if (to === "resolved") {
      const [photos, reopened] = await Promise.all([
        supabase.from("attachments").select("created_at").eq("issue_id", issue).eq("kind", "after").order("created_at", { ascending: false }).limit(1).maybeSingle(),
        supabase.from("issue_events").select("created_at").eq("issue_id", issue).eq("to_status", "reopened").order("seq", { ascending: false }).limit(1).maybeSingle(),
      ]);
      if (photos.error || reopened.error) return { ok: false, code: "FAILED" };
      // After "Not yet", the old photo does not count.
      const shown = photos.data && (!reopened.data || new Date(photos.data.created_at) > new Date(reopened.data.created_at));
      if (!shown && !noPhoto) return { ok: false, code: "INVALID_INPUT", field: "noPhoto", detail: t("work.noPhotoMissing") };
      if (!shown && note) words = `${note}\n${t("work.noPhotoNote", { reason: noPhoto! })}`;
    }
    return settle(supabase, issue, userId, await supabase.rpc("transition_issue", { p_issue: issue, p_to: to, p_note: words, p_seen: seen }));
  });
}

export async function assignIssue(input: z.input<typeof assignSchema>) {
  return act(assignSchema, input, async ({ issue, person, seen }, supabase, userId) =>
    settle(supabase, issue, userId, await supabase.rpc("assign_issue", { p_issue: issue, p_person: person, p_seen: seen })));
}

export async function setPriority(input: z.input<typeof prioritySchema>) {
  return act(prioritySchema, input, async ({ issue, priority, reason, seen }, supabase, userId) =>
    settle(supabase, issue, userId, await supabase.rpc("set_priority", { p_issue: issue, p_priority: priority, p_reason: reason, p_seen: seen })));
}

export async function addComment(input: z.input<typeof commentSchema>) {
  return act(commentSchema, input, async ({ issue, body, internal }, supabase, userId) =>
    settle(supabase, issue, userId, await supabase.rpc("add_comment", { p_issue: issue, p_body: body, p_internal: internal })));
}

export async function rateIssue(input: z.input<typeof ratingSchema>) {
  return act(ratingSchema, input, async ({ issue, rating, feedback }, supabase, userId) =>
    settle(supabase, issue, userId, await supabase.rpc("rate_issue", { p_issue: issue, p_rating: rating, p_feedback: feedback || undefined })));
}

/** For the command box. An action, not an address, so what is typed never lands in a log. */
export async function findAnything(input: z.input<typeof findSchema>) {
  return act(findSchema, input, async ({ community, words }, supabase) => {
    const like = `%${words.replace(/[\\%_]/g, "\\$&")}%`;
    const [issues, people, places, info] = await Promise.all([
      supabase.rpc("list_issues", { p_community: community, p_state: "all", p_search: words, p_limit: 5 }),
      supabase.from("memberships").select("id, person:profiles!memberships_user_id_fkey!inner(full_name)").eq("community_id", community)
        .in("status", ["active", "pending", "suspended"]).ilike("person.full_name", like).limit(5),
      getPlaces(community),
      supabase.from("communities").select("prefix").eq("id", community).maybeSingle(),
    ]);
    if (issues.error || people.error || !info.data) return { ok: false, code: "FAILED" };
    const wanted = words.toLowerCase();
    return {
      ok: true,
      data: {
        issues: issues.data.map((issue) => ({ number: issue.number, code: issueCode(info.data!.prefix, issue.number), title: issue.title })),
        people: people.data.map((row) => ({ member: row.id, name: row.person.full_name })),
        places: places.filter((place) => place.label.toLowerCase().includes(wanted)).slice(0, 5).map((place) => ({ id: place.id, name: place.label })),
      },
    };
  });
}
