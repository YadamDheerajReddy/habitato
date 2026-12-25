import { z } from "zod";
import { ISSUE_STATUSES, PRIORITIES, REASON_MAX } from "@/lib/domain";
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

/** What the screen was showing when the person pressed the button. */
const seen = z.object({ status: z.enum(ISSUE_STATUSES), assignee_id: z.uuid().nullable(), priority: z.enum(PRIORITIES) });
const reason = z.string().trim().max(REASON_MAX);

export const moveSchema = z.object({ issue: z.uuid(), to: z.enum(ISSUE_STATUSES), note: reason.optional(), noPhoto: z.string().trim().max(200).optional(), seen });
export const assignSchema = z.object({ issue: z.uuid(), person: z.uuid(), seen });
export const prioritySchema = z.object({ issue: z.uuid(), priority: z.enum(PRIORITIES), reason: reason.min(1), seen });

export const COMMENT_MAX = 2000;
export const commentSchema = z.object({ issue: z.uuid(), body: z.string().trim().min(1).max(COMMENT_MAX), internal: z.boolean() });
export const FEEDBACK_MAX = 500;
export const ratingSchema = z.object({ issue: z.uuid(), rating: z.int().min(1).max(5), feedback: z.string().trim().max(FEEDBACK_MAX).optional() });
export const findSchema = z.object({ community: z.uuid(), words: z.string().trim().min(2).max(60) });

const kind = z.enum(["report", "before", "after", "comment"]);
export type PhotoKind = z.output<typeof kind>;
export const uploadSchema = z.object({ issue: z.uuid(), kind, extension: z.enum(["webp", "jpg"]) });
const path = z.string().max(200);
export const photoSchema = z.object({
  issue: z.uuid(),
  kind,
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
