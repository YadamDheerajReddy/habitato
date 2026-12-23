import { z } from "zod";
import { COMMUNITY_TYPES, MEMBER_ROLES } from "@/lib/domain";
import { Constants } from "@/lib/supabase/database.types";

const id = z.uuid();
export const residencySchema = z.enum(Constants.public.Enums.residency_type);
export const roleSchema = z.enum(MEMBER_ROLES);
/** A real calendar day. */
export const daySchema = z.iso.date();
const reason = z.string().trim().min(1).max(1000);

export const inviteSchema = z.object({
  community: id,
  role: roleSchema,
  name: z.string().trim().min(1).max(80),
  unit: id.nullable(),
  residency: residencySchema.nullable(),
  livesHere: z.boolean(),
  stayEndsOn: daySchema.nullable(),
  categories: z.array(id).max(30),
  autoApprove: z.boolean(),
});
export const posterSchema = z.object({ community: id, block: id.nullable() });
export const importRowSchema = z.object({
  name: z.string().trim().min(1).max(80),
  unit: id,
  residency: residencySchema,
  stayEndsOn: daySchema.nullable(),
});
export const importSchema = z.object({ community: id, rows: z.array(importRowSchema).min(1).max(200) });
export const revokeSchema = z.object({ invite: id });
export const redeemSchema = z.object({ code: z.string().min(1).max(40), unit: id.nullable(), residency: residencySchema.nullable().optional() });
export const decideSchema = z.discriminatedUnion("approve", [
  z.object({ member: id, approve: z.literal(true) }),
  z.object({ member: id, approve: z.literal(false), reason }),
]);
export const updateSchema = z.object({
  member: id,
  changes: z
    .object({
      role: roleSchema,
      location_id: id,
      residency: residencySchema,
      lives_here: z.boolean(),
      stay_ends_on: daySchema.nullable(),
      status: z.enum(["active", "suspended"]),
      handles_sensitive: z.boolean(),
      category_ids: z.array(id).max(30),
    })
    .partial()
    .strict()
    .refine((changes) => Object.keys(changes).length > 0),
});
export type MemberChanges = z.infer<typeof updateSchema>["changes"];
export const endSchema = z.object({ member: id, reason, handOverTo: id.nullable() });

/** What preview_invite answers. Checked, because the database returns plain JSON. */
export const previewSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    community: z.string(),
    type: z.enum(COMMUNITY_TYPES),
    kind: z.enum(["personal", "poster", "import"]),
    role: roleSchema,
    residency: residencySchema.nullable(),
    place: z.string().nullable(),
    units: z.array(z.object({ id, name: z.string(), floor: z.string().nullable(), block: z.string() })),
  }),
  z.object({ ok: z.literal(false), code: z.enum(["INVALID_CODE", "RATE_LIMITED", "ALREADY_MEMBER"]), slug: z.string().optional() }),
]);
export type InvitePreview = Extract<z.infer<typeof previewSchema>, { ok: true }>;

export const redeemedSchema = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), slug: z.string(), status: z.enum(["active", "pending"]) }),
  z.object({ ok: z.literal(false), code: z.enum(["INVALID_CODE", "RATE_LIMITED", "ALREADY_MEMBER", "INVALID_INPUT"]) }),
]);
export const madeInviteSchema = z.object({ id, code: z.string() });
export const madeInvitesSchema = z.array(z.object({ row: z.number(), code: z.string() }));
