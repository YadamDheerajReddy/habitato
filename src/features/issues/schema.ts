import { z } from "zod";
import { PRIORITIES } from "@/lib/domain";
import { TEXT_MAX, TEXT_MIN } from "./text";

export const reportSchema = z.object({
  community: z.uuid(),
  /** Made on the phone. Sending the same one twice makes one issue. */
  clientId: z.uuid(),
  text: z.string().trim().min(TEXT_MIN).max(TEXT_MAX),
  place: z.uuid(),
  category: z.uuid(),
  priority: z.enum(PRIORITIES),
  visibility: z.enum(["community", "private"]),
  anonymous: z.boolean(),
});
export type ReportInput = z.input<typeof reportSchema>;

export const issueSchema = z.object({ issue: z.uuid() });

export const uploadSchema = z.object({ issue: z.uuid(), extension: z.enum(["webp", "jpg"]) });
const path = z.string().max(200);
export const photoSchema = z.object({
  issue: z.uuid(),
  photo: path,
  thumb: path,
  mime: z.enum(["image/webp", "image/jpeg"]),
  bytes: z.int().min(1).max(1_048_576),
  width: z.int().min(1).max(1600),
  height: z.int().min(1).max(1600),
});

export const ISSUE_STATES = ["open", "late", "fixed", "all"] as const;
export type IssueState = (typeof ISSUE_STATES)[number];

/** Filters live in the address, so a list can be shared and the back button works. Nonsense is ignored. */
export const filterSchema = z.object({
  q: z.string().trim().max(100).catch(""),
  state: z.enum(ISSUE_STATES).catch("open"),
  block: z.uuid().optional().catch(undefined),
  category: z.uuid().optional().catch(undefined),
  /** The last issue of the page before: its time, then its id. */
  after: z.string().regex(/^[0-9T:.+-]{10,40}Z?_[0-9a-f-]{36}$/).optional().catch(undefined),
});
export type Filters = z.output<typeof filterSchema>;
