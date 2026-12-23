"use server";

import { refresh } from "next/cache";
import { act, done } from "@/lib/action";
import { failure, type Result } from "@/lib/result";
import {
  decideSchema, endSchema, importSchema, inviteSchema, madeInviteSchema, madeInvitesSchema, posterSchema, redeemedSchema, redeemSchema,
  revokeSchema, updateSchema,
} from "./schema";

// Every rule about who may do what lives in the database functions (document 04, section 6).

function afterwards<T>(result: Result<T>) {
  // Refused changes refresh too: someone else may have got there first.
  refresh();
  return result;
}

export async function createInvite(input: unknown): Promise<Result<{ code: string }>> {
  return act(inviteSchema, input, async (value, supabase) => {
    const { data, error } = await supabase.rpc("create_invite", {
      p_community: value.community,
      p_role: value.role,
      p_invitee_name: value.name,
      p_location: value.unit ?? undefined,
      p_residency: value.residency ?? undefined,
      p_lives_here: value.livesHere,
      p_stay_ends_on: value.stayEndsOn ?? undefined,
      p_category_ids: value.categories,
      p_auto_approve: value.autoApprove,
    });
    if (error) return failure(error);
    return afterwards({ ok: true, data: { code: madeInviteSchema.parse(data).code } });
  });
}

export async function createPoster(input: unknown): Promise<Result<{ code: string }>> {
  return act(posterSchema, input, async ({ community, block }, supabase) => {
    const { data, error } = await supabase.rpc("create_invite", { p_community: community, p_kind: "poster", p_location: block ?? undefined });
    if (error) return failure(error);
    return afterwards({ ok: true, data: { code: madeInviteSchema.parse(data).code } });
  });
}

export async function importInvites(input: unknown): Promise<Result<string[]>> {
  return act(importSchema, input, async ({ community, rows }, supabase) => {
    const { data, error } = await supabase.rpc("import_invites", {
      p_community: community,
      p_rows: rows.map((row) => ({ name: row.name, location_id: row.unit, residency: row.residency, stay_ends_on: row.stayEndsOn })),
    });
    if (error) return failure(error);
    const made = madeInvitesSchema.parse(data).sort((a, b) => a.row - b.row);
    return { ok: true, data: made.map((item) => item.code) };
  });
}

export async function revokeInvite(input: unknown): Promise<Result> {
  return act(revokeSchema, input, async ({ invite }, supabase) => afterwards(done(await supabase.rpc("revoke_invite", { p_invite: invite }))));
}

export async function redeemInvite(input: unknown): Promise<Result<{ slug: string; status: "active" | "pending" }>> {
  return act(redeemSchema, input, async ({ code, unit, residency }, supabase) => {
    const { data, error } = await supabase.rpc("redeem_invite", { p_code: code, p_unit: unit ?? undefined, p_residency: residency ?? undefined });
    if (error) return failure(error);
    const answer = redeemedSchema.parse(data);
    return answer.ok ? { ok: true, data: { slug: answer.slug, status: answer.status } } : answer;
  });
}

export async function decideRequest(input: unknown): Promise<Result> {
  return act(decideSchema, input, async (value, supabase) =>
    afterwards(done(await supabase.rpc("decide_request", { p_member: value.member, p_approve: value.approve, p_reason: value.approve ? undefined : value.reason }))),
  );
}

export async function updateMember(input: unknown): Promise<Result> {
  return act(updateSchema, input, async ({ member, changes }, supabase) =>
    afterwards(done(await supabase.rpc("update_member", { p_member: member, p_changes: changes }))),
  );
}

export async function endMembership(input: unknown): Promise<Result> {
  return act(endSchema, input, async ({ member, reason, handOverTo }, supabase) =>
    afterwards(done(await supabase.rpc("end_membership", { p_member: member, p_reason: reason, p_hand_over_to: handOverTo ?? undefined }))),
  );
}
