import { expect, it } from "vitest";
import { t } from "@/lib/i18n";
import { whenText } from "./when";

// 23 December, 5:30 pm in India.
const now = new Date("2026-12-23T12:00:00Z");
it.each([
  ["2026-12-23T11:00:00Z", "4:30 pm"],
  ["2026-12-23T19:00:00Z", "12:30 am tomorrow"],
  ["2026-12-22T18:00:00Z", "11:30 pm yesterday"],
  ["2026-12-25T03:30:00Z", "25 Dec, 9:00 am"],
  ["2027-01-02T03:30:00Z", "2 Jan 2027, 9:00 am"],
])("%s reads %s", (date, expected) => expect(whenText(new Date(date), now, "Asia/Kolkata", t)).toBe(expected));
