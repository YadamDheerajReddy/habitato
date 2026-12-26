"use client";

import { cn } from "cn";
import { t } from "@/lib/i18n";
import { deadlineState, deadlineText, type DeadlineInput } from "@/lib/time/deadline";
import { useServerNow } from "@/lib/time/use-server-now";

/** The bar is decoration; the words beside it carry the meaning. It counts down from the server's time. */
export function DeadlineBar({ label, className, now, ...input }: DeadlineInput & { label?: string; className?: string }) {
  const state = deadlineState({ ...input, now: useServerNow(now.toISOString()) });
  const late = state.kind === "late";
  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-4 font-semibold">
        {label && <span>{label}</span>}
        <span className={cn("tabular-nums", late && "text-late")}>{deadlineText(state, t)}</span>
      </div>
      <div aria-hidden="true" className="mt-2 h-2 overflow-hidden rounded-full bg-subtle">
        <div
          className={cn("h-full rounded-full", late ? "bg-late" : "bg-lit")}
          style={{ width: `${Math.round(state.used * 100)}%` }}
        />
      </div>
    </div>
  );
}
