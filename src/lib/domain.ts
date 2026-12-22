/** The fixed lists from document 04, section 3. Phase 1 generates these from the database. */
export const COMMUNITY_TYPES = ["gated_community", "hostel"] as const;
export type CommunityType = (typeof COMMUNITY_TYPES)[number];

export const MEMBER_ROLES = ["resident", "staff", "guard", "manager", "committee", "admin"] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];

export const ISSUE_STATUSES = [
  "submitted",
  "acknowledged",
  "assigned",
  "in_progress",
  "on_hold",
  "resolved",
  "closed",
  "reopened",
  "declined",
  "merged",
  "withdrawn",
] as const;
export type IssueStatus = (typeof ISSUE_STATUSES)[number];

/** Guards exist only in gated communities. */
export const rolesFor = (type: CommunityType): MemberRole[] =>
  MEMBER_ROLES.filter((role) => type === "gated_community" || role !== "guard");
