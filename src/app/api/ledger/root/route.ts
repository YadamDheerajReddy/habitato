import { connection } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Public: the last week of daily fingerprints, with no community name or id. A daily GitHub
 * Action copies them into ledger/fingerprints.csv, where nobody with database access can change them.
 */
export async function GET() {
  await connection();
  const { data, error } = await createAdminClient().rpc("ledger_roots").abortSignal(AbortSignal.timeout(5000));
  if (error) {
    console.error("fingerprints: database did not answer", error.code || "no code");
    return Response.json({ code: "FAILED" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const fingerprints = data.map((row) => ({ date: row.as_of, entries: row.event_count, fingerprint: row.root_hash }));
  return Response.json({ fingerprints }, { headers: { "Cache-Control": "public, max-age=0, s-maxage=300" } });
}
