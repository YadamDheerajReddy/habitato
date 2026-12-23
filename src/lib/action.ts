import "server-only";
import type { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { failure, type Result } from "@/lib/result";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * The first steps of every Server Action: who is signed in, and is the input sound.
 * Whether this person may do it is decided in the database, never here.
 */
export async function act<S extends z.ZodType, T>(
  schema: S,
  input: unknown,
  work: (input: z.output<S>, supabase: Client, userId: string) => Promise<Result<T>>,
): Promise<Result<T>> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    if (!data?.claims.sub) return { ok: false, code: "NOT_SIGNED_IN" };
    const parsed = schema.safeParse(input);
    if (!parsed.success) return { ok: false, code: "INVALID_INPUT", field: parsed.error.issues[0]?.path.join(".") };
    return await work(parsed.data, supabase, data.claims.sub);
  } catch (error) {
    // The name only: a message could repeat what the person typed.
    console.error("Action failed:", error instanceof Error ? error.name : "unknown");
    return { ok: false, code: "FAILED" };
  }
}

type Answer = { data: unknown; error: { message?: string; code?: string; details?: string | null } | null };

/** For a database function that answers yes, or raises one of our codes. */
export const done = ({ error }: Answer): Result => (error ? failure(error) : { ok: true, data: null });

/** For a direct write. Row security hides rows instead of refusing, so "nothing changed" means "not allowed". */
export function changed({ data, error }: Answer): Result {
  if (error) return failure(error);
  return Array.isArray(data) && data.length > 0 ? { ok: true, data: null } : { ok: false, code: "FORBIDDEN" };
}
