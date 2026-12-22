import { describe, expect, it } from "vitest";
import { t } from "@/lib/i18n";
import { deadlineState, deadlineText } from "./deadline";

const now = new Date("2026-12-23T12:00:00Z");
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
const text = (start: number, due: number, held?: number) =>
  deadlineText(
    deadlineState({ startedAt: at(start), dueAt: at(due), now, heldSince: held === undefined ? null : at(held) }),
    t,
  );

describe("deadline text", () => {
  it.each([
    [130, "2 h 10 min left"],
    [120, "2 h left"],
    [59, "59 min left"],
    [0.5, "0 min left"],
    [24 * 60, "1 day left"],
    [71 * 60, "2 days left"],
    [0, "1 min late"],
    [-40, "40 min late"],
    [-3 * 24 * 60, "3 days late"],
  ])("due in %d minutes reads %s", (due, expected) => {
    expect(text(-6000, due)).toBe(expected);
  });

  it("stands still while on hold, even after the old deadline passes", () => {
    expect(text(-300, -10, -70)).toBe("Paused, 1 h left");
  });

  it("measures the share of time used, between 0 and 1", () => {
    expect(deadlineState({ startedAt: at(-30), dueAt: at(90), now }).used).toBe(0.25);
    expect(deadlineState({ startedAt: at(10), dueAt: at(90), now }).used).toBe(0);
    expect(deadlineState({ startedAt: at(-90), dueAt: at(-10), now }).used).toBe(1);
  });
});
