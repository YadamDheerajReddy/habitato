"use server";

import { z } from "zod";
import { act, done } from "@/lib/action";
import { failure } from "@/lib/result";
import { whenText } from "@/lib/time/when";
import { t } from "@/lib/i18n";
import { issueSchema, photoSchema, reportSchema, type ReportInput } from "./schema";
import { splitReport } from "./text";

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
  return act(photoSchema, input, async ({ issue, photo, thumb, mime, bytes, width, height }, supabase) =>
    done(await supabase.rpc("add_attachment", {
      p_issue: issue, p_kind: "report", p_path: photo, p_thumb_path: thumb, p_mime: mime, p_bytes: bytes, p_width: width, p_height: height,
    })));
}

export async function toggleSupport(input: z.input<typeof issueSchema>) {
  return act(issueSchema, input, async ({ issue }, supabase) => {
    const { data, error } = await supabase.rpc("toggle_support", { p_issue: issue });
    if (error) return failure(error);
    return { ok: true, data: z.object({ supported: z.boolean(), count: z.number() }).parse(data) };
  });
}
