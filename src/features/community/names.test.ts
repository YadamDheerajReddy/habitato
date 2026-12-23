import { describe, expect, it } from "vitest";
import { cleanCode, joinLink, showCode } from "@/features/members/codes";
import { suggestPrefix, suggestSlug, toMinutes, toSpan } from "./names";

describe("suggestions", () => {
  it.each([["Skyline Meadows", "skyline-meadows", "SKY"], ["  St. Mary's Café, Block 2 ", "st-mary-s-cafe-block-2", "STM"], ["आशा", "", ""], ["7", "7", ""]])(
    "for %s", (name, slug, prefix) => {
      expect(suggestSlug(name)).toBe(slug);
      expect(suggestPrefix(name)).toBe(prefix);
    });
});

describe("times", () => {
  it.each([[15, 15, "minutes"], [120, 2, "hours"], [1440, 1, "days"], [90, 90, "minutes"], [10080, 7, "days"]] as const)("shows %i minutes simply", (minutes, amount, unit) => {
    expect(toSpan(minutes)).toEqual({ amount, unit });
    expect(toMinutes(toSpan(minutes))).toBe(minutes);
  });
});

describe("invite codes", () => {
  it("reads back whatever way it was typed", () => {
    expect(showCode("abcdefghjklm")).toBe("ABCD-EFGH-JKLM");
    expect(cleanCode(" abcd efgh-JKLM ")).toBe("ABCDEFGHJKLM");
    expect(joinLink("https://x.app", "ABCDEFGHJKLM")).toBe("https://x.app/join?code=ABCD-EFGH-JKLM");
  });
});
