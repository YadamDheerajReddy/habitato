import { z } from "zod";
import type { CommunityType, MemberRole } from "@/lib/domain";
import { MEMBER_ROLES, PRIORITIES } from "@/lib/domain";
import { t } from "@/lib/i18n";
import type { Enums, Json } from "@/lib/supabase/database.types";

export type HistoryEntry = {
  seq: number; type: Enums<"event_type">; to: Enums<"issue_status"> | null; label: string; note: string | null; at: string; data: Json;
  actor: string | null; assignee: string | null;
};

const details = z.object({ to: z.enum(PRIORITIES as [string, ...string[]]), level: z.number(), into: z.string() }).partial().catch({});

/** One plain sentence for each line of history. */
export function entryText(entry: HistoryEntry): string {
  const data = details.parse(entry.data);
  switch (entry.type) {
    case "created": return t("history.created");
    case "status_changed":
      if (entry.to === "closed" && entry.label === "system") return t("history.closedItself");
      return entry.to ? t(`history.status.${entry.to}`) : t("history.changed");
    case "assigned": return entry.assignee ? t("history.assigned", { name: entry.assignee }) : t("history.assignedSomeone");
    case "priority_changed": return data.to ? t("history.priority", { priority: t(`priority.${data.to as Enums<"issue_priority">}`) }) : t("history.changed");
    case "commented": return t("history.commented");
    case "attachment_added": return t("history.photo");
    case "escalated": return t(data.level === 1 ? "history.nearDeadline" : data.level === 2 ? "history.missedDeadline" : "history.farPast");
    case "merged": return t(entry.to === "merged" ? "history.merged" : "history.mergedHere");
    case "rated": return t("history.rated");
    case "identity_disclosed": return t("history.changed");
  }
}

/** A name when there is one, "Reporter" when it is hidden, otherwise the role. Never a number or an id. */
export function actorText(entry: Pick<HistoryEntry, "actor" | "label">, type: CommunityType): string {
  if (entry.actor) return entry.actor;
  if (entry.label === "reporter") return t("person.reporter");
  return (MEMBER_ROLES as readonly string[]).includes(entry.label) ? t(`role.${type}.${entry.label as MemberRole}`) : t("history.system");
}
