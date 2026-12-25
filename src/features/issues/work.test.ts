import { describe, expect, it } from "vitest";
import type { IssueStatus } from "@/lib/domain";
import { actionsFor, byUrgency, columnOf, dropOn, suggestWorkers, type Hat, type Move, type WorkAction } from "./work";

// The same list as status_transitions in the database.
const move = (from: IssueStatus, to: IssueStatus, ...actors: string[]): Move[] => actors.map((actor) => ({ from, to, actor }));
const moves: Move[] = [
  ...move("submitted", "acknowledged", "manager"), ...move("submitted", "declined", "manager"), ...move("acknowledged", "declined", "manager"),
  ...move("submitted", "withdrawn", "reporter"), ...move("acknowledged", "withdrawn", "reporter"),
  ...move("assigned", "in_progress", "assignee", "manager"), ...move("assigned", "on_hold", "assignee", "manager"),
  ...move("in_progress", "on_hold", "assignee", "manager"), ...move("on_hold", "in_progress", "assignee", "manager"),
  ...move("in_progress", "resolved", "assignee", "manager"), ...move("resolved", "closed", "reporter", "system"),
  ...move("resolved", "reopened", "reporter"), ...move("closed", "reopened", "reporter"), ...move("declined", "reopened", "reporter"),
  ...move("reopened", "in_progress", "assignee", "manager"),
];
const now = new Date("2027-01-10T12:00:00Z");
const can = (status: IssueStatus, hats: Hat[], extra: { assignee?: string | null; closedAt?: string; appealed?: boolean } = {}) =>
  actionsFor({ status, assignee: "ravi", ...extra }, hats, moves, now);

describe("the buttons on an issue", () => {
  it("shows a neighbour nothing", () => {
    for (const status of ["submitted", "assigned", "in_progress", "resolved", "closed"] as const) expect(can(status, [])).toEqual([]);
  });
  it("lets a manager assign, prioritise and decline a new report", () => {
    expect(can("submitted", ["manager"], { assignee: null })).toEqual(["assign", "acknowledge", "priority", "decline"]);
  });
  it("gives staff one main button at each step", () => {
    expect(can("assigned", ["assignee"])).toEqual(["start", "hold"]);
    expect(can("in_progress", ["assignee"])).toEqual(["resolve", "hold"]);
    expect(can("on_hold", ["assignee"])).toEqual(["resume"]);
    expect(can("resolved", ["assignee"])).toEqual([]);
  });
  it("asks only the reporter whether it is fixed", () => {
    expect(can("resolved", ["reporter"])).toEqual(["confirm", "notYet"]);
    expect(can("resolved", ["manager"])).toEqual([]);
  });
  it("stops a withdrawal once work is given out", () => {
    expect(can("submitted", ["reporter"])).toEqual(["withdraw"]);
    expect(can("assigned", ["reporter"])).toEqual([]);
  });
  it("allows reopening for seven days", () => {
    expect(can("closed", ["reporter"], { closedAt: "2027-01-04T12:00:00Z" })).toEqual(["reopen"]);
    expect(can("closed", ["reporter"], { closedAt: "2027-01-03T11:00:00Z" })).toEqual([]);
  });
  it("allows one appeal", () => {
    expect(can("declined", ["reporter"])).toEqual(["appeal"]);
    expect(can("declined", ["reporter"], { appealed: true })).toEqual([]);
  });
});

describe("the board", () => {
  const card = (status: IssueStatus, assignee: string | null = "ravi") => ({ status, actions: actionsFor({ status, assignee }, ["manager"], moves, now) });
  it("puts every open status in a column, and finished ones in none", () => {
    expect((["submitted", "reopened", "assigned", "on_hold", "resolved", "closed", "merged"] as const).map(columnOf)).toEqual(["new", "new", "assigned", "progress", "resolved", null, null]);
  });
  it("turns a drop into the matching action, so a reason is still asked for", () => {
    expect(dropOn("assigned", card("submitted", null))).toEqual({ action: "assign" });
    expect(dropOn("progress", card("assigned"))).toEqual({ action: "start" });
    expect(dropOn("resolved", card("in_progress"))).toEqual({ action: "resolve" });
    expect(dropOn("progress", card("reopened"))).toEqual({ action: "start" });
  });
  it("says why a drop cannot be done", () => {
    expect(dropOn("progress", card("submitted", null))).toEqual({ refused: "assignFirst" });
    expect(dropOn("resolved", card("assigned"))).toEqual({ refused: "startFirst" });
    expect(dropOn("resolved", card("on_hold"))).toEqual({ refused: "startFirst" });
    expect(dropOn("new", card("in_progress"))).toEqual({ refused: "noWayBack" });
    expect(dropOn("progress", card("resolved"))).toEqual({ refused: "reporterDecides" });
    expect(dropOn("progress", card("on_hold"))).toBeNull();
  });
  it("never offers a drop the buttons would not", () => {
    for (const status of ["submitted", "acknowledged", "assigned", "in_progress", "on_hold", "reopened", "resolved"] as const)
      for (const column of ["new", "assigned", "progress", "resolved"] as const) {
        const result = dropOn(column, card(status));
        if (result && "action" in result) expect(card(status).actions).toContain<WorkAction>(result.action);
      }
  });
  it("sorts by deadline, with paused work last", () => {
    const list = [{ status: "on_hold", dueAt: "2027-01-01T00:00:00Z" }, { status: "assigned", dueAt: "2027-01-03T00:00:00Z" }, { status: "in_progress", dueAt: "2027-01-02T00:00:00Z" }] as const;
    expect(list.toSorted(byUrgency).map((item) => item.status)).toEqual(["in_progress", "assigned", "on_hold"]);
  });
  it("suggests whoever handles the work and has the least of it", () => {
    const person = (id: string, work: string[], jobs: number) => ({ id, name: id, role: "staff" as const, work, jobs });
    const { suggested, others } = suggestWorkers([person("busy", ["water"], 4), person("free", ["water"], 0), person("other", ["lift"], 0)], "water");
    expect([suggested.map((p) => p.id), others.map((p) => p.id)]).toEqual([["free", "busy"], ["other"]]);
  });
});
