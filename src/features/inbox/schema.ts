import { z } from "zod";

/** One of three: some of them, everything about one issue, or all that had arrived by a moment. */
export const readSchema = z.union([
  z.strictObject({ ids: z.array(z.uuid()).min(1).max(100) }),
  z.strictObject({ issue: z.uuid() }),
  z.strictObject({ until: z.iso.datetime({ offset: true }) }),
]);

const base64url = (min: number, max: number) => z.string().regex(/^[A-Za-z0-9_-]+$/).min(min).max(max);
export const phoneSchema = z.object({ endpoint: z.url({ protocol: /^https$/ }).max(2000), p256dh: base64url(80, 100), auth: base64url(16, 40) });
export const endpointSchema = phoneSchema.pick({ endpoint: true });

/** Pages by time and id, like the lists of issues. */
export const pageSchema = z.object({ after: z.string().regex(/^[0-9T:.+-]{10,40}Z?_[0-9a-f-]{36}$/).optional().catch(undefined) });
