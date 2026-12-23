import { z } from "zod";
import { COMMUNITY_TYPES, PRIORITIES } from "@/lib/domain";
import { CATEGORY_ICONS } from "./icons";

const id = z.uuid();
const name = z.string().trim().min(1).max(80);

export const blockSchema = z.object({ name, floors: z.int().min(1).max(60), per_floor: z.int().min(1).max(40) });
export type Block = z.infer<typeof blockSchema>;
export const setupSchema = z.object({
  type: z.enum(COMMUNITY_TYPES),
  name: z.string().trim().min(2).max(80),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).min(2).max(80),
  prefix: z.string().regex(/^[A-Z]{2,5}$/),
  blocks: z.array(blockSchema).min(1).max(30),
});
export const addBlockSchema = z.object({ community: id, block: blockSchema });
export const addPlaceSchema = z.object({
  community: id,
  parent: id.nullable(),
  kind: z.enum(["common_area", "asset", "unit"]),
  name,
  isGate: z.boolean(),
});
export const changePlaceSchema = z.object({ place: id, name, isGate: z.boolean() });
export const placeSchema = z.object({ place: id });
export const movePlaceSchema = z.object({ place: id, by: z.union([z.literal(-1), z.literal(1)]) });
export const categorySchema = z.object({
  category: id,
  name: z.string().trim().min(1).max(60),
  icon: z.enum(CATEGORY_ICONS),
  priority: z.enum(PRIORITIES),
  assignee: id.nullable(),
  active: z.boolean(),
});
const minutes = z.int().min(1).max(525600);
export const deadlinesSchema = z.object({
  community: id,
  rows: z
    .array(z.object({ priority: z.enum(PRIORITIES), reply: minutes, fix: minutes }).refine((row) => row.fix > row.reply, { path: ["fix"] }))
    .length(4),
});
export const contactSchema = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().regex(/^\+?[0-9][0-9 -]{1,18}[0-9]$/),
});
export const contactsSchema = z.object({ community: id, contacts: z.array(contactSchema).max(10) });
export const profileSchema = z.object({ name, locale: z.enum(["en", "hi", "te"]) });
export const photoSchema = z.object({ path: z.string().max(100).nullable() });
