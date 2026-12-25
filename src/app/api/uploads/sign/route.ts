import { z } from "zod";
import { uploadSchema } from "@/features/issues/schema";
import { failure, type ErrorCode } from "@/lib/result";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

const refuse = (code: ErrorCode, status: number) => Response.json({ code }, { status });
const statuses: Partial<Record<ErrorCode, number>> = { NOT_FOUND: 404, FORBIDDEN: 403, RATE_LIMITED: 429, FAILED: 500 };

/**
 * Signs one photo and its thumbnail. The database checks the person, as that person, and picks the
 * addresses. The secret key then signs exactly those two, so the stored file has no owner to look up.
 */
export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getClaims();
  if (!session?.claims.sub) return refuse("NOT_SIGNED_IN", 401);
  const input = uploadSchema.safeParse(await request.json().catch(() => null));
  if (!input.success) return refuse("INVALID_INPUT", 400);

  const { data, error } = await supabase.rpc("start_upload", { p_issue: input.data.issue, p_kind: input.data.kind, p_extension: input.data.extension });
  if (error) {
    const { code } = failure(error);
    return refuse(code, statuses[code] ?? 400);
  }
  const paths = z.object({ photo: z.string(), thumb: z.string() }).parse(data);
  const bucket = createAdminClient().storage.from("issue-photos");
  const [photo, thumb] = await Promise.all([bucket.createSignedUploadUrl(paths.photo), bucket.createSignedUploadUrl(paths.thumb)]);
  if (photo.error || thumb.error) {
    console.error("Upload signing failed");
    return refuse("FAILED", 500);
  }
  return Response.json({ photo: { path: paths.photo, token: photo.data.token }, thumb: { path: paths.thumb, token: thumb.data.token } });
}
