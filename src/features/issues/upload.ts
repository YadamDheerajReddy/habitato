import { z } from "zod";
import { createClient } from "@/lib/supabase/browser";
import { extensionOf, type Shrunk } from "@/lib/photo";
import { attachPhoto } from "./actions";
import type { PhotoKind } from "./schema";

const slot = z.object({ path: z.string(), token: z.string() });
const signed = z.object({ photo: slot, thumb: slot });
export type Uploaded = { photo: string; thumb: string };

/** Sends the two files. Throws when anything goes wrong; the caller offers to try again. */
export async function sendFiles(issue: string, kind: PhotoKind, { photo, thumb }: Shrunk): Promise<Uploaded> {
  const response = await fetch("/api/uploads/sign", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ issue, kind, extension: extensionOf(photo.blob) }),
  });
  if (!response.ok) throw new Error("not signed");
  const to = signed.parse(await response.json());
  const bucket = createClient().storage.from("issue-photos");
  const results = await Promise.all([
    bucket.uploadToSignedUrl(to.photo.path, to.photo.token, photo.blob, { contentType: photo.blob.type }),
    bucket.uploadToSignedUrl(to.thumb.path, to.thumb.token, thumb.blob, { contentType: thumb.blob.type }),
  ]);
  if (results.some((result) => result.error)) throw new Error("not uploaded");
  return { photo: to.photo.path, thumb: to.thumb.path };
}

export async function recordPhoto(issue: string, kind: PhotoKind, paths: Uploaded, { photo }: Shrunk) {
  const result = await attachPhoto({
    issue, kind, ...paths, mime: photo.blob.type === "image/webp" ? "image/webp" : "image/jpeg", bytes: photo.blob.size, width: photo.width, height: photo.height,
  });
  if (!result.ok) throw new Error(result.code);
}
