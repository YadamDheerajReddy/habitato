"use server";

import { z } from "zod";
import { act } from "@/lib/action";
import { failure } from "@/lib/result";
import { fetchAll } from "@/lib/supabase/all";

const serverCheck = z.object({ first_broken: z.int().nullable(), intact: z.boolean() });

/** The server's own answer, and the exact text of every entry so the browser can repeat the sums. */
export async function readLedger(input: { issue: string }) {
  return act(z.object({ issue: z.uuid() }), input, async ({ issue }, supabase) => {
    // The entries first: one added in between can then only make the server count more, never fewer.
    const entries = await fetchAll((from, to) => supabase.rpc("ledger_payloads", { p_issue: issue }, { get: true }).order("seq").range(from, to)).catch(() => null);
    const { data, error } = await supabase.rpc("verify_issue_ledger", { p_issue: issue }, { get: true });
    if (error) return failure(error);
    if (!entries) return { ok: false, code: "FAILED" };
    const { intact, first_broken } = serverCheck.parse(data);
    return { ok: true, data: { entries, intact, firstBroken: first_broken } };
  });
}
export type LedgerAnswer = Awaited<ReturnType<typeof readLedger>>;
