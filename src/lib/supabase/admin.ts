import "server-only";
import { createClient } from "@supabase/supabase-js";
import { serverEnv } from "@/lib/env/server";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Skips row security. Allowed in four places only (document 02, section 4):
 * upload signing, the worker, the ledger fingerprint route, demo sign-in and reset.
 * eslint.config.mjs refuses it anywhere else.
 */
export function createAdminClient() {
  if (!serverEnv.SUPABASE_SECRET_KEY) throw new Error("SUPABASE_SECRET_KEY is not set");
  return createClient<Database>(serverEnv.NEXT_PUBLIC_SUPABASE_URL, serverEnv.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
