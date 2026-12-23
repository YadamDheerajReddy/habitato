import { describe, expect, it } from "vitest";
import { MEMBER_ROLES } from "@/lib/domain";
import { isLeavingSoon, mayManage, stayText } from "./people";

describe("people", () => {
  it("counts days across a month's end and a leap day", () => {
    expect(stayText("2028-03-01", "2028-02-28")).toContain("2 days");
    expect(stayText("2026-12-23", "2026-12-23")).toBe("Stay ends today");
  });
  it("calls the last week, and anything overdue, leaving soon", () => {
    const at = (stayEndsOn: string | null, status = "active" as const) => isLeavingSoon({ status, stayEndsOn }, "2026-12-23");
    expect([at("2026-12-30"), at("2026-12-31"), at("2026-12-01"), at(null)]).toEqual([true, false, true, false]);
  });
  it("lets managers act on residents only", () => {
    expect(MEMBER_ROLES.filter((role) => mayManage("manager", role))).toEqual(["resident"]);
    expect(MEMBER_ROLES.filter((role) => mayManage("admin", role))).toEqual([...MEMBER_ROLES]);
    expect(MEMBER_ROLES.filter((role) => mayManage("committee", role))).toEqual([]);
  });
});
