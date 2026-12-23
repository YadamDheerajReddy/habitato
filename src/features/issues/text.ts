export const TEXT_MIN = 5;
export const TEXT_MAX = 4000;
const TITLE_MAX = 120;

/**
 * People write one text. The first sentence becomes the title. When that is too long for a
 * title, it is cut at a word and the whole text is kept as the description, so nothing is lost.
 */
export function splitReport(text: string): { title: string; description: string } {
  const whole = text.trim();
  // A full stop inside "No. 4" or "2.5" does not end a sentence; one before a space and a longer text does.
  const end = whole.search(/\n|(?<=।)\s|(?<=[^\s.]{3}[.!?])\s/u);
  const first = (end === -1 ? whole : whole.slice(0, end)).trim();
  if (first.length >= TEXT_MIN && first.length <= TITLE_MAX) return { title: first.replace(/[.।]$/u, ""), description: whole.slice(first.length).trim() };
  const line = whole.replace(/\s+/g, " ");
  if (line.length <= TITLE_MAX) return { title: line, description: "" };
  const cut = line.slice(0, TITLE_MAX - 1);
  const space = cut.lastIndexOf(" ");
  return { title: `${(space > 40 ? cut.slice(0, space) : Array.from(cut).slice(0, -1).join("")).replace(/[\s,;:.]+$/, "")}…`, description: whole };
}

/** "SKY-0142", the same way the database writes it. */
export const issueCode = (prefix: string, number: number) => `${prefix}-${String(number).padStart(4, "0")}`;
