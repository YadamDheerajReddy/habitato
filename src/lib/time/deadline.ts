import type { Translate } from "@/lib/i18n";

const MINUTE = 60_000;
const HOUR = 60;
const DAY = 24 * HOUR;

export type DeadlineInput = {
  startedAt: Date;
  dueAt: Date;
  /** Server time, so a wrong phone clock cannot change the answer. */
  now: Date;
  /** Set while the issue is on hold: the clock stands still at this moment. */
  heldSince?: Date | null;
};

export type DeadlineState = {
  kind: "running" | "late" | "paused";
  minutes: number;
  /** Share of the time used, from 0 to 1. */
  used: number;
};

export function deadlineState({ startedAt, dueAt, now, heldSince }: DeadlineInput): DeadlineState {
  const at = (heldSince ?? now).getTime();
  const remaining = dueAt.getTime() - at;
  const total = dueAt.getTime() - startedAt.getTime();
  const used = total <= 0 ? 1 : Math.min(1, Math.max(0, (at - startedAt.getTime()) / total));
  // Round against the reader's hopes: time left rounds down, lateness is at least a minute.
  if (remaining <= 0) {
    return { kind: "late", minutes: Math.max(1, Math.floor(-remaining / MINUTE)), used: 1 };
  }
  return { kind: heldSince ? "paused" : "running", minutes: Math.floor(remaining / MINUTE), used };
}

export function durationText(minutes: number, t: Translate): string {
  if (minutes < HOUR) return t("deadline.minutes", { n: minutes });
  if (minutes < DAY) {
    const h = Math.floor(minutes / HOUR);
    const m = minutes % HOUR;
    return m === 0 ? t("deadline.hours", { n: h }) : t("deadline.hoursMinutes", { h, m });
  }
  const days = Math.floor(minutes / DAY);
  return days === 1 ? t("deadline.day") : t("deadline.days", { n: days });
}

export function deadlineText(state: DeadlineState, t: Translate): string {
  const time = durationText(state.minutes, t);
  if (state.kind === "late") return t("deadline.late", { time });
  if (state.kind === "paused") return t("deadline.paused", { time });
  return t("deadline.left", { time });
}
