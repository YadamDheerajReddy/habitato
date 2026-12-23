import type { Translate } from "@/lib/i18n";

const format = (date: Date, zone: string, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: zone, ...options }).format(date);
const dayOf = (date: Date, zone: string) => format(date, zone, { year: "numeric", month: "2-digit", day: "2-digit" });

/** "4:30 pm" */
const clock = (date: Date, zone: string) => format(date, zone, { hour: "numeric", minute: "2-digit", hour12: true }).replace(/\s/g, " ").toLowerCase();

/** "4:30 pm" today, "9:00 am tomorrow", "24 Dec, 9:00 am" otherwise. Always in the community's own time. */
export function whenText(date: Date, now: Date, zone: string, t: Translate): string {
  const time = clock(date, zone);
  const day = dayOf(date, zone);
  if (day === dayOf(now, zone)) return time;
  if (day === dayOf(new Date(now.getTime() + 86_400_000), zone)) return t("when.tomorrow", { time });
  if (day === dayOf(new Date(now.getTime() - 86_400_000), zone)) return t("when.yesterday", { time });
  const sameYear = format(date, zone, { year: "numeric" }) === format(now, zone, { year: "numeric" });
  return `${format(date, zone, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) })}, ${time}`;
}

/** "Wednesday 23 December 2026, 4:30 pm" */
export const fullWhen = (date: Date, zone: string) =>
  `${format(date, zone, { weekday: "long" })} ${format(date, zone, { day: "numeric", month: "long", year: "numeric" })}, ${clock(date, zone)}`;
