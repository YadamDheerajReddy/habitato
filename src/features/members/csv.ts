import type { CommunityType, ResidencyType } from "@/lib/domain";
import { t } from "@/lib/i18n";

export const COLUMNS = ["name", "block", "flat", "type", "end_date"] as const;
export const MAX_ROWS = 2000;

/** Reads quoted cells, commas inside them, and the line endings Excel and phones write. */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]];
  let cell = "";
  let quoted = false;
  const source = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  // Some spreadsheets separate with semicolons. The first line tells.
  const heading = source.slice(0, source.indexOf("\n") + 1 || undefined);
  const comma = heading.includes(",") ? "," : heading.includes(";") ? ";" : heading.includes("\t") ? "\t" : ",";
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (source[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"' && cell.trim() === "") { quoted = true; cell = ""; }
    else if (c === comma) { rows[rows.length - 1].push(cell); cell = ""; }
    else if (c === "\n") { rows[rows.length - 1].push(cell); cell = ""; rows.push([]); }
    else cell += c;
  }
  rows[rows.length - 1].push(cell);
  return rows.map((row) => row.map((value) => value.trim()));
}

/** A cell starting with one of these could run as a formula, so it gets a quote mark in front. */
export function toCsv(rows: string[][]): string {
  const safe = (value: string) => {
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  // The mark at the start makes Excel read Hindi and Telugu names correctly.
  return `\uFEFF${rows.map((row) => row.map(safe).join(",")).join("\r\n")}\r\n`;
}

/** 2027-03-31, or 31/03/2027 as Excel shows it in India. */
export function readDate(text: string): string | null {
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text);
  const local = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(text);
  const [year, month, day] = iso ? [iso[1], iso[2], iso[3]] : local ? [local[3], local[2], local[1]] : ["", "", ""];
  if (!year) return null;
  const date = `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  const real = new Date(`${date}T00:00:00Z`);
  return !Number.isNaN(real.getTime()) && real.toISOString().startsWith(date) ? date : null;
}

export type CleanRow = { name: string; unit: string; residency: ResidencyType; stayEndsOn: string | null };
export type CheckedRow = { line: number; cells: string[]; errors: string[]; clean?: CleanRow };
type Unit = { id: string; name: string; block: string };
type Sheet = { ok: true; rows: CheckedRow[] } | { ok: false; error: string };

const key = (block: string, unit: string) => `${block.trim().toLowerCase()}|${unit.trim().toLowerCase()}`;

/** Checks every row and says what is wrong with each. The server checks the clean ones again. */
export function checkSheet(text: string, { type, units, today }: { type: CommunityType; units: Unit[]; today: string }): Sheet {
  const [heading = [], ...body] = parseCsv(text);
  const at = heading.map((cell) => cell.toLowerCase().replace(/\s+/g, "_"));
  // "room" is accepted, since that is the word hostels see.
  const where = COLUMNS.map((column) => (column === "flat" && !at.includes("flat") ? at.indexOf("room") : at.indexOf(column)));
  const missing = COLUMNS.filter((column, index) => where[index] < 0 && column !== "end_date" && !(column === "type" && type === "hostel"));
  if (missing.length) return { ok: false, error: t("import.missing", { columns: missing.join(", ") }) };

  const filled = body.map((row, index) => ({ row, line: index + 2 })).filter(({ row }) => row.some(Boolean));
  if (filled.length === 0) return { ok: false, error: t("import.empty") };
  if (filled.length > MAX_ROWS) return { ok: false, error: t("import.tooMany", { max: MAX_ROWS }) };

  const known = new Map(units.map((unit) => [key(unit.block, unit.name), unit.id]));
  const blocks = new Set(units.map((unit) => unit.block.toLowerCase()));
  const seen = new Set<string>();
  const word = t(`words.${type}.unit`);
  return {
    ok: true,
    rows: filled.map(({ row, line }) => {
      const cells = where.map((index) => (index < 0 ? "" : (row[index] ?? "")));
      const [name, block, flat, kind, end] = cells;
      const errors: string[] = [];
      if (!name) errors.push(t("import.noName"));
      if (name.length > 80) errors.push(t("import.longName"));
      const unit = known.get(key(block, flat));
      if (!blocks.has(block.toLowerCase())) errors.push(t("import.noBlock", { block: block || "?" }));
      else if (!unit) errors.push(t("import.noUnit", { unit: word, place: `${block} ${flat || "?"}` }));
      const residency = type === "hostel" && !kind ? "student" : kind.toLowerCase();
      const allowed: string[] = type === "hostel" ? ["student"] : ["owner", "tenant"];
      if (!allowed.includes(residency)) errors.push(t(type === "hostel" ? "import.typeHostel" : "import.typeGated"));
      const stayEndsOn = end ? readDate(end) : null;
      if (end && !stayEndsOn) errors.push(t("import.badDate"));
      else if (stayEndsOn && stayEndsOn < today) errors.push(t("import.pastDate"));
      const person = `${name.toLowerCase()}|${unit}`;
      if (name && unit && seen.has(person)) errors.push(t("import.twice"));
      seen.add(person);
      return errors.length || !unit ? { line, cells, errors } : { line, cells, errors, clean: { name, unit, residency: residency as ResidencyType, stayEndsOn } };
    }),
  };
}
