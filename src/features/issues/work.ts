import type { IssueStatus, MemberRole, Priority } from "@/lib/domain";

/** What a person is to one issue. The database decides again; this only picks which buttons to show. */
export type Hat = "reporter" | "assignee" | "manager";
/** One row of status_transitions. */
export type Move = { from: IssueStatus; to: IssueStatus; actor: string };

/** In the order the buttons are shown. The first one is the main button. */
export const WORK_ACTIONS = [
  "confirm", "notYet", "start", "resume", "resolve", "assign", "reassign", "acknowledge", "hold", "reopen", "appeal", "priority", "withdraw", "decline",
] as const;
export type WorkAction = (typeof WORK_ACTIONS)[number];

/** What every screen that changes issues knows about one of them. */
export type WorkIssue = {
  id: string; number: number; code: string; title: string; status: IssueStatus; priority: Priority; category: string; categoryName: string;
  assignee: string | null; assigneeName: string | null; startedAt: string; actions: WorkAction[];
};
/** The version this screen is showing. If it is no longer the newest one, the database refuses. */
export const seenOf = ({ status, assignee, priority }: Pick<WorkIssue, "status" | "assignee" | "priority">) => ({ status, assignee_id: assignee, priority });

const OPEN: IssueStatus[] = ["submitted", "acknowledged", "assigned", "in_progress", "on_hold", "reopened"];
export const isOpen = (status: IssueStatus) => OPEN.includes(status);

export const REOPEN_DAYS = 7;
const DAY = 86_400_000;

type Facts = { status: IssueStatus; assignee: string | null; closedAt?: string | null; appealed?: boolean };

function nameOf(move: Move): WorkAction | null {
  switch (move.to) {
    case "acknowledged": return "acknowledge";
    case "in_progress": return move.from === "on_hold" ? "resume" : "start";
    case "on_hold": return "hold";
    case "resolved": return "resolve";
    case "closed": return "confirm";
    case "declined": return "decline";
    case "withdrawn": return "withdraw";
    case "reopened": return move.from === "resolved" ? "notYet" : move.from === "closed" ? "reopen" : "appeal";
    default: return null;
  }
}

/** Only what this person can do to this issue now. */
export function actionsFor(issue: Facts, hats: Hat[], moves: Move[], now: Date): WorkAction[] {
  const can = new Set<WorkAction>();
  for (const move of moves) {
    if (move.from !== issue.status || !hats.some((hat) => hat === move.actor)) continue;
    const action = nameOf(move);
    if (action) can.add(action);
  }
  if (!issue.closedAt || now.getTime() - new Date(issue.closedAt).getTime() > REOPEN_DAYS * DAY) can.delete("reopen");
  if (issue.appealed) can.delete("appeal");
  if (hats.includes("manager") && isOpen(issue.status)) can.add(issue.assignee ? "reassign" : "assign").add("priority");
  return WORK_ACTIONS.filter((action) => can.has(action));
}

export const TARGET = {
  acknowledge: "acknowledged", start: "in_progress", resume: "in_progress", hold: "on_hold", resolve: "resolved", confirm: "closed",
  notYet: "reopened", reopen: "reopened", appeal: "reopened", decline: "declined", withdraw: "withdrawn",
} as const satisfies Partial<Record<WorkAction, IssueStatus>>;

export const COLUMNS = ["new", "assigned", "progress", "resolved"] as const;
export type Column = (typeof COLUMNS)[number];

export function columnOf(status: IssueStatus): Column | null {
  if (status === "submitted" || status === "acknowledged" || status === "reopened") return "new";
  if (status === "assigned") return "assigned";
  if (status === "in_progress" || status === "on_hold") return "progress";
  return status === "resolved" ? "resolved" : null;
}

export type Refusal = "assignFirst" | "startFirst" | "reporterDecides" | "noWayBack";

/** What dropping a card on a column means: an action, which may still ask for a reason, or why it cannot be done. */
export function dropOn(column: Column, issue: Pick<WorkIssue, "status" | "actions">): { action: WorkAction } | { refused: Refusal } | null {
  const from = columnOf(issue.status);
  if (from === column || !from) return null;
  const first = (...wanted: WorkAction[]) => wanted.find((action) => issue.actions.includes(action));
  if (from === "resolved") return { refused: "reporterDecides" };
  if (column === "new") return { refused: "noWayBack" };
  if (column === "assigned") {
    const action = from === "new" ? first("assign", "reassign") : undefined;
    return action ? { action } : { refused: "noWayBack" };
  }
  const action = column === "progress" ? first("start") : first("resolve");
  return action ? { action } : { refused: from === "new" ? "assignFirst" : "startFirst" };
}

/** Late work first, then the soonest deadline. Paused work comes last, because its clock stands still. */
export const byUrgency = (a: { status: IssueStatus; dueAt: string }, b: { status: IssueStatus; dueAt: string }) =>
  Number(a.status === "on_hold") - Number(b.status === "on_hold") || new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();

export type Worker = { id: string; name: string; role: MemberRole; work: string[]; jobs: number };

/** People who handle this kind of problem come first, and among them whoever has the least to do. */
export function suggestWorkers(workers: Worker[], category: string) {
  const sorted = workers.toSorted((a, b) => a.jobs - b.jobs || a.name.localeCompare(b.name));
  return { suggested: sorted.filter((worker) => worker.work.includes(category)), others: sorted.filter((worker) => !worker.work.includes(category)) };
}
