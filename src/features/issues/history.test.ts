import { expect, it } from "vitest";
import { actorText, entryText, type HistoryEntry } from "./history";

const entry = (change: Partial<HistoryEntry>): HistoryEntry => ({ seq: 1, type: "created", to: null, label: "reporter", note: null, at: "", data: {}, actor: null, assignee: null, ...change });

it("says what happened in plain words", () => {
  expect(entryText(entry({}))).toBe("Reported");
  expect(entryText(entry({ type: "assigned", assignee: "Ravi" }))).toBe("Assigned to Ravi");
  expect(entryText(entry({ type: "status_changed", to: "in_progress" }))).toBe("Work started");
  expect(entryText(entry({ type: "priority_changed", data: { from: "low", to: "high" } }))).toBe("Priority changed to High");
  expect(entryText(entry({ type: "escalated", data: { level: 2 } }))).toBe("The deadline was missed");
  expect(entryText(entry({ type: "priority_changed", data: null }))).toBe("Something changed");
});

it("never shows who an anonymous reporter is", () => {
  expect(actorText(entry({}), "hostel")).toBe("Reporter");
  expect(actorText(entry({ actor: "Asha" }), "hostel")).toBe("Asha");
  expect(actorText(entry({ label: "manager" }), "hostel")).toBe("Warden");
  expect(actorText(entry({ label: "system" }), "hostel")).toBe("System");
});
