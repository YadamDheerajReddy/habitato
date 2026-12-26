import { serverEnv } from "@/lib/env/server";
import { sendPush } from "@/lib/push/send";
import { hasSecret, runWorker } from "@/lib/push/worker";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 60;
const BUDGET_MS = 25_000;

const must = <T,>({ data, error }: { data: T; error: { code?: string } | null }): T => {
  if (error) throw new Error(`database ${error.code ?? "unknown"}`);
  return data;
};

/** Woken by the database when pushes wait (document 02, section 8). Nobody else has the secret. */
export async function POST(request: Request) {
  if (!hasSecret(request.headers.get("authorization"), serverEnv.WORKER_SECRET)) return Response.json({ code: "FORBIDDEN" }, { status: 401 });
  const supabase = createAdminClient();
  const appUrl = serverEnv.NEXT_PUBLIC_APP_URL;
  const keys = {
    // Push services want a way to reach the sender. Apple refuses an address without https.
    subject: appUrl.startsWith("https://") ? new URL(appUrl).origin : "mailto:nobody@habitato.invalid",
    publicKey: serverEnv.NEXT_PUBLIC_VAPID_PUBLIC_KEY, privateKey: serverEnv.VAPID_PRIVATE_KEY,
  };
  const end = Date.now() + BUDGET_MS;
  try {
    const count = await runWorker({
      claim: async (limit) => must(await supabase.rpc("worker_claim_jobs", { p_limit: limit })) ?? [],
      targets: async (ids) => must(await supabase.rpc("worker_push_targets", { p_notifications: ids })) ?? [],
      send: (target, message) => sendPush(target, message, keys),
      drop: async (id) => { must(await supabase.rpc("worker_drop_push", { p_id: id })); },
      finish: async (id, error) => { must(await supabase.rpc("worker_finish_job", { p_id: id, p_error: error })); },
      timeLeft: () => Date.now() < end,
    });
    if (count.failed) console.error("worker: pushes failed", count.failed);
    return Response.json(count);
  } catch (error) {
    // Jobs that were claimed come back by themselves after five minutes.
    console.error("worker stopped:", error instanceof Error ? error.message : "unknown");
    return Response.json({ code: "FAILED" }, { status: 500 });
  }
}
