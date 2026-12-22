import { Constants, type Enums } from "@/lib/supabase/database.types";

/** The fixed lists from document 04, section 3, taken from the database's own types. */
const lists = Constants.public.Enums;

export const COMMUNITY_TYPES = lists.community_type;
export type CommunityType = Enums<"community_type">;

export const MEMBER_ROLES = lists.member_role;
export type MemberRole = Enums<"member_role">;

export const ISSUE_STATUSES = lists.issue_status;
export type IssueStatus = Enums<"issue_status">;

/** Guards exist only in gated communities. */
export const rolesFor = (type: CommunityType): MemberRole[] =>
  MEMBER_ROLES.filter((role) => type === "gated_community" || role !== "guard");
