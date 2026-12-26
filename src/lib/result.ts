import { t } from "@/lib/i18n";
import type en from "@/messages/en.json";

export type ErrorCode = keyof typeof en.errors;
export type Failure = { ok: false; code: ErrorCode; field?: string; /** A fuller sentence than the code alone gives. */ detail?: string };
export type Result<T = null> = { ok: true; data: T } | Failure;

const known = [
  "NOT_SIGNED_IN", "NOT_FOUND", "FORBIDDEN", "ILLEGAL_TRANSITION", "NOTE_REQUIRED", "RATE_LIMITED", "NOT_AVAILABLE", "HAS_OPEN_JOBS",
  "INVALID_INPUT", "INVALID_CODE", "ALREADY_MEMBER", "LAST_ADMIN", "HANDOVER_REFUSED", "SLUG_TAKEN", "PLACE_IN_USE", "NAME_TAKEN",
] as const satisfies ErrorCode[];

/** What went wrong, safe to log: a code and nothing else, because a message could repeat what someone typed. */
export const reason = (error: { code?: string; details?: string | null }) => error.code || /\(([A-Z][A-Z0-9_]{2,})\)/.exec(error.details ?? "")?.[1] || "no code";

/** Turns a database refusal into one of our codes. Anything unexpected becomes FAILED, with no detail shown. */
export function failure(error: { message?: string; code?: string; details?: string | null }): Failure {
  const code = known.find((item) => item === error.message);
  if (code) return error.details ? { ok: false, code, field: error.details } : { ok: false, code };
  if (error.code === "23505") return { ok: false, code: "NAME_TAKEN" };
  if (error.code === "23514" || error.code === "22P02") return { ok: false, code: "INVALID_INPUT" };
  if (error.code === "42501") return { ok: false, code: "FORBIDDEN" };
  console.error("Unexpected database answer:", reason(error));
  return { ok: false, code: "FAILED" };
}

export const failureText = (result: Failure) => result.detail ?? t(`errors.${result.code}`);
