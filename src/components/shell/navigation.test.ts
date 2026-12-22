import { describe, expect, it } from "vitest";
import { COMMUNITY_TYPES, MEMBER_ROLES, rolesFor } from "@/lib/domain";
import { landingPage, phoneMenu, sideMenu } from "./navigation";

describe("menus", () => {
  it("never shows guest passes or the gate in a hostel, for any role", () => {
    for (const role of MEMBER_ROLES.filter((r) => r !== "guard")) {
      const menu = sideMenu({ type: "hostel", role, livesHere: true, handler: true });
      expect(menu).not.toContain("guests");
      expect(menu).not.toContain("gate");
    }
    expect(rolesFor("hostel")).not.toContain("guard");
  });

  it("shows the Safe Desk to handlers only, and not to an admin for being one", () => {
    expect(sideMenu({ type: "hostel", role: "admin" })).not.toContain("safeDesk");
    expect(sideMenu({ type: "hostel", role: "admin", handler: true })).toContain("safeDesk");
  });

  it("puts each person's own work first", () => {
    const first = (role: (typeof MEMBER_ROLES)[number]) => sideMenu({ type: "gated_community", role })[0];
    expect(first("staff")).toBe("jobs");
    expect(first("guard")).toBe("gate");
    expect(first("manager")).toBe("board");
    expect(first("resident")).toBe("home");
    expect(sideMenu({ type: "hostel", role: "committee" })[1]).toBe("transparency");
  });

  it("keeps settings for admins", () => {
    for (const role of MEMBER_ROLES) {
      expect(sideMenu({ type: "gated_community", role }).includes("settings")).toBe(role === "admin");
    }
  });

  it("gives every role five phone items with Report in the middle, and no repeats", () => {
    for (const type of COMMUNITY_TYPES)
      for (const role of rolesFor(type)) {
        expect(phoneMenu({ type, role })).toHaveLength(5);
        expect(phoneMenu({ type, role })[2]).toBe("report");
        const side = sideMenu({ type, role, handler: true, livesHere: true });
        expect(new Set(side).size).toBe(side.length);
      }
  });

  it("lands people where document 05 says", () => {
    expect(MEMBER_ROLES.map(landingPage)).toEqual(["home", "jobs", "gate", "board", "home", "home"]);
  });
});
