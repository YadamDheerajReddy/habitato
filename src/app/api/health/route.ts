import { createClient } from "@supabase/supabase-js";
import { connection } from "next/server";
import { publicEnv } from "@/lib/env/public";

/** Asks the database one small question. A daily call also keeps the free project awake. */
export async function GET() {
  await connection();
  const supabase = createClient(
    publicEnv.NEXT_PUBLIC_SUPABASE_URL,
    publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
  const { data, error } = await supabase.rpc("ping").abortSignal(AbortSignal.timeout(5000));
  const answered = !error && data === true;
  if (!answered) console.error("health: database did not answer", error?.code || "no code");
  return Response.json(
    { ok: answered, database: answered ? "answered" : "no answer" },
    { status: answered ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
