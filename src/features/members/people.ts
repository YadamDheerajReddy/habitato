import type { CommunityType, MemberRole, MemberStatus, ResidencyType } from "@/lib/domain";
import { t } from "@/lib/i18n";

export type Member = {
  id: string; userId: string; name: string; photo?: string; role: MemberRole; status: MemberStatus; residency: ResidencyType | null;
  unitId: string | null; blockId: string | null; place: string | null; livesHere: boolean; stayEndsOn: string | null; work: string[];
  handler: boolean; openJobs: number;
};
export type Invited = {
  id: string; kind: string; name: string | null; role: MemberRole; residency: ResidencyType | null; blockId: string | null; place: string | null;
  expiresAt: string; work: string[]; usedCount: number;
};

/** Whole days from one calendar day to another. Both are YYYY-MM-DD. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

export const LEAVING_DAYS = 7;
export const isLeavingSoon = (member: Pick<Member, "status" | "stayEndsOn">, today: string) =>
  member.status === "active" && !!member.stayEndsOn && daysBetween(today, member.stayEndsOn) <= LEAVING_DAYS;

/** Admins act on everyone, managers on residents. The database holds the same rule. */
export const mayManage = (viewer: MemberRole, role: MemberRole) => viewer === "admin" || (viewer === "manager" && role === "resident");

export const describe = (type: CommunityType, role: MemberRole, residency: ResidencyType | null) =>
  role === "resident" && residency ? t(`residency.${residency}`) : t(`role.${type}.${role}`);

export function stayText(stayEndsOn: string, today: string) {
  const days = daysBetween(today, stayEndsOn);
  if (days < 0) return t("people.stayEnded");
  if (days === 0) return t("people.stayEndsToday");
  return days === 1 ? t("people.stayEndsTomorrow") : t("people.stayEndsIn", { n: days });
}
