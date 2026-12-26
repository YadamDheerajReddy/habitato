"use server";

import type { z } from "zod";
import { act, done } from "@/lib/action";
import { endpointSchema, phoneSchema, readSchema } from "./schema";

export async function markRead(input: z.input<typeof readSchema>) {
  return act(readSchema, input, async (what, supabase) =>
    done(await supabase.rpc("mark_read", "ids" in what ? { p_ids: what.ids } : "issue" in what ? { p_issue: what.issue } : { p_until: what.until })));
}

/** This phone receives this person's pushes from now on. */
export async function savePhone(input: z.input<typeof phoneSchema>) {
  return act(phoneSchema, input, async ({ endpoint, p256dh, auth }, supabase) =>
    done(await supabase.rpc("save_push", { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth })));
}

export async function forgetPhone(input: z.input<typeof endpointSchema>) {
  return act(endpointSchema, input, async ({ endpoint }, supabase) => done(await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint)));
}
