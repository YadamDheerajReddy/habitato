"use client";

import { useOptimistic, type ReactNode } from "react";
import { StatusChip } from "@/components/issue/status-chip";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { useReady } from "@/lib/use-ready";
import type { WorkAction, WorkIssue } from "../work";
import { useWork, type Guess } from "./use-work";
import type { WorkTools } from "./work-dialogs";

const quiet: WorkAction[] = ["withdraw", "decline"];

/** Who has it and by when, then only the buttons this person can use now. */
export function IssuePanel({ issue, late, tools, question, children }: { issue: WorkIssue; late: boolean; tools: WorkTools; question: string | null; children: ReactNode }) {
  const [guess, setGuess] = useOptimistic<Guess | null, Guess>(null, (_, next) => next);
  const { run, pending, dialog } = useWork({ tools, guess: setGuess });
  const ready = useReady();
  return (
    <section className="grid gap-4 rounded-md border bg-card p-4" aria-label={t("issue.who")}>
      <StatusChip status={guess ? guess.status : late ? "overdue" : issue.status} className="justify-self-start" />
      {children}
      {question && !guess && <h2 className="type-section">{question}</h2>}
      {issue.actions.length > 0 && (
        <div role="group" aria-label={t("work.label")} className="flex flex-wrap gap-2">
          {issue.actions.map((action, index) => (
            <Button key={action} variant={index === 0 ? "default" : quiet.includes(action) ? "ghost" : "outline"} disabled={pending || !ready}
              onClick={(event) => run(action, issue, event.currentTarget)}>{t(`work.actions.${action}`)}</Button>
          ))}
        </div>
      )}
      {dialog}
    </section>
  );
}
