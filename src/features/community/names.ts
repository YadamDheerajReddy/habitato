/** "Skyline Meadows" becomes "skyline-meadows". Accents are dropped; other scripts give nothing, so the person types one. */
export const suggestSlug = (name: string) =>
  name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/, "");

/** The first three letters, as in SKY-0142. */
export const suggestPrefix = (name: string) => name.normalize("NFKD").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 3);

export type Span = { amount: number; unit: "minutes" | "hours" | "days" };
const size = { minutes: 1, hours: 60, days: 1440 };

/** 1440 minutes reads better as 1 day. */
export function toSpan(minutes: number): Span {
  const unit = minutes % 1440 === 0 ? "days" : minutes % 60 === 0 ? "hours" : "minutes";
  return { amount: minutes / size[unit], unit };
}
export const toMinutes = ({ amount, unit }: Span) => amount * size[unit];
