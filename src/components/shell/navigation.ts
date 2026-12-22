import type { CommunityType, MemberRole } from "@/lib/domain";

/** Every menu destination and its address under /c/[slug] (document 05, sections 1 and 2). */
export const NAV_PATHS = {
  home: "",
  issues: "/issues",
  report: "/report",
  inbox: "/inbox",
  jobs: "/jobs",
  gate: "/gate",
  board: "/board",
  people: "/settings/people",
  mine: "/mine",
  notices: "/notices",
  transparency: "/transparency",
  safeDesk: "/safe-desk",
  guests: "/guests",
  settings: "/settings",
} as const;
export type NavKey = keyof typeof NAV_PATHS | "me";

export type Viewer = {
  type: CommunityType;
  role: MemberRole;
  /** Trusted with the Safe Desk. Being an admin does not make someone a handler. */
  handler?: boolean;
  /** Has a home flat and lives in it. */
  livesHere?: boolean;
};

const phone: Record<MemberRole, NavKey[]> = {
  resident: ["home", "issues", "report", "inbox", "me"],
  staff: ["jobs", "issues", "report", "inbox", "me"],
  guard: ["gate", "issues", "report", "inbox", "me"],
  manager: ["home", "board", "report", "inbox", "me"],
  committee: ["home", "issues", "report", "transparency", "me"],
  admin: ["home", "board", "report", "inbox", "me"],
};

export const phoneMenu = ({ role }: Viewer): NavKey[] => phone[role];

/** The menu only hides things. The database is what refuses them. */
export function sideMenu({ type, role, handler, livesHere }: Viewer): NavKey[] {
  const manages = role === "manager" || role === "admin";
  const gated = type === "gated_community";
  const items: NavKey[] = [];
  if (role === "staff") items.push("jobs");
  if (role === "guard") items.push("gate");
  if (manages) items.push("board", "people");
  if (role === "committee") items.push("home", "transparency", "issues", "mine", "notices");
  else items.push("home", "issues", "mine", "notices", "transparency");
  if (gated && livesHere) items.push("guests");
  if (gated && manages) items.push("gate");
  if (handler) items.push("safeDesk");
  if (role === "admin") items.push("settings");
  return items;
}

/** Where a person lands after signing in. */
export function landingPage(role: MemberRole): NavKey {
  if (role === "staff") return "jobs";
  if (role === "guard") return "gate";
  if (role === "manager") return "board";
  return "home";
}
