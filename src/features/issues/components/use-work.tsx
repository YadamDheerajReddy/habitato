"use client";

import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import type { IssueStatus } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText, type Result } from "@/lib/result";
import { assignIssue, moveIssue } from "../actions";
import { seenOf, TARGET, type WorkAction, type WorkIssue, type Worker } from "../work";
import { AssignDialog, PriorityDialog, ReasonOnly, ReopenDialog, ResolveDialog, WithdrawDialog, type Asked, type Finish, type WorkTools } from "./work-dialogs";

/** What a screen shows at once, before the server has answered. It rolls back by itself if the answer is no. */
export type Guess = { id: string; status: IssueStatus; assignee: string | null; assigneeName: string | null };

const PROBLEM_MS = 10_000;

/**
 * Everything a person can do to an issue, shared by the issue page, the Board and Jobs. Steps that need
 * nothing more happen at once. The rest open their dialog first, however they were started.
 */
export function useWork({ tools, camera = false, guess }: { tools: WorkTools; camera?: boolean; guess: (next: Guess) => void }) {
  const [asked, setAsked] = useState<Asked | null>(null);
  const [pending, start] = useTransition();

  const now = (issue: WorkIssue, next: Partial<Guess>, work: () => Promise<Result>, said: string) =>
    start(async () => {
      guess({ id: issue.id, status: issue.status, assignee: issue.assignee, assigneeName: issue.assigneeName, ...next });
      try {
        const result = await work();
        if (result.ok) toast.success(said);
        else toast.error(failureText(result), { duration: PROBLEM_MS });
      } catch {
        toast.error(t("issue.noSignal"), { duration: PROBLEM_MS });
      }
    });
  const move = (issue: WorkIssue, action: "acknowledge" | "start" | "resume" | "confirm" | "withdraw") => {
    const to = TARGET[action];
    now(issue, { status: to }, () => moveIssue({ issue: issue.id, to, seen: seenOf(issue) }), t(`history.status.${to}`));
  };
  const assign = (issue: WorkIssue, worker: Worker) => {
    const fresh = issue.status === "submitted" || issue.status === "acknowledged" || issue.status === "reopened";
    now(issue, { status: fresh ? "assigned" : issue.status, assignee: worker.id, assigneeName: worker.name },
      () => assignIssue({ issue: issue.id, person: worker.id, seen: seenOf(issue) }), t("history.assigned", { name: worker.name }));
  };

  const run = (action: WorkAction, issue: WorkIssue, from: HTMLElement | null) => {
    if (action === "acknowledge" || action === "start" || action === "resume" || action === "confirm") return move(issue, action);
    setAsked((last) => ({ action, issue, from, open: true, key: (last?.key ?? 0) + 1 }));
  };

  // A dialog closes when the issue has moved on, because its question no longer fits. The message says why.
  const finish: Finish = (result, said) => {
    if (result.ok) toast.success(said);
    else if (result.code === "ILLEGAL_TRANSITION" || result.code === "NOT_FOUND") toast.error(failureText(result), { duration: PROBLEM_MS });
    else return failureText(result);
    return true;
  };

  let dialog: ReactNode = null;
  if (asked) {
    const { action, issue } = asked;
    const onOpenChange = (open: boolean) => setAsked((last) => last && { ...last, open });
    const shared = { key: asked.key, issue, open: asked.open, onOpenChange, returnTo: asked.from };
    const { key, ...props } = shared;
    if (action === "decline" || action === "hold") dialog = <ReasonOnly key={key} {...props} action={action} finish={finish} />;
    else if (action === "resolve") dialog = <ResolveDialog key={key} {...props} finish={finish} camera={camera} />;
    else if (action === "notYet" || action === "reopen" || action === "appeal") dialog = <ReopenDialog key={key} {...props} action={action} finish={finish} />;
    else if (action === "priority") dialog = <PriorityDialog key={key} {...props} finish={finish} tools={tools} />;
    else if (action === "assign" || action === "reassign") dialog = <AssignDialog key={key} {...props} tools={tools} onPick={(worker) => { onOpenChange(false); assign(issue, worker); }} />;
    else if (action === "withdraw") dialog = <WithdrawDialog key={key} open={asked.open} onOpenChange={onOpenChange} returnTo={asked.from} onConfirm={() => { onOpenChange(false); move(issue, "withdraw"); }} />;
  }
  return { run, pending, dialog };
}
