import { z } from "zod";
import { PRIORITIES } from "@/lib/domain";

/** A half-written report, kept on this phone only. Photos are not kept. */
const draftSchema = z.object({
  clientId: z.uuid(),
  text: z.string().max(5000),
  place: z.string().max(40),
  category: z.uuid().nullable(),
  priority: z.enum(PRIORITIES).nullable(),
  visibility: z.enum(["community", "private"]).nullable(),
  anonymous: z.boolean(),
});
export type Draft = z.output<typeof draftSchema>;

const PREFIX = "habitato:report:";

export const newDraft = (place = ""): Draft => ({ clientId: crypto.randomUUID(), text: "", place, category: null, priority: null, visibility: null, anonymous: false });

/** Storage can be full, or turned off. A report must still work then. */
const quietly = <T,>(work: () => T): T | null => {
  try {
    return work();
  } catch {
    return null;
  }
};

export const loadDraft = (member: string) => quietly(() => draftSchema.safeParse(JSON.parse(localStorage.getItem(PREFIX + member) ?? "null")).data ?? null);
export const saveDraft = (member: string, draft: Draft) => quietly(() => localStorage.setItem(PREFIX + member, JSON.stringify(draft)));
export const dropDraft = (member: string) => quietly(() => localStorage.removeItem(PREFIX + member));
/** On sign-out, nothing written here may stay behind for the next person. */
export const dropAllDrafts = () => quietly(() => Object.keys(localStorage).filter((key) => key.startsWith(PREFIX)).forEach((key) => localStorage.removeItem(key)));
