"use client";

import { useState, useTransition } from "react";
import { Download, Printer } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { Field, FormError } from "@/components/form/field";
import { Qr } from "@/components/qr";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { useReady } from "@/lib/use-ready";
import { importInvites } from "../actions";
import { joinLink, showCode } from "../codes";
import { checkSheet, COLUMNS, toCsv, type CheckedRow } from "../csv";
import type { Community } from "./people-screen";

const BATCH = 200;
const MAX_BYTES = 1_000_000;

type Props = { community: Community; units: { id: string; name: string; block: string }[]; today: string };
type Slip = { name: string; place: string; code: string };

function download(name: string, rows: string[][]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([toCsv(rows)], { type: "text/csv;charset=utf-8" }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

export function ImportSheet({ community, units, today }: Props) {
  const ready = useReady();
  const [rows, setRows] = useState<CheckedRow[]>();
  const [slips, setSlips] = useState<Slip[]>([]);
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const clean = rows?.filter((row) => row.clean) ?? [];
  const bad = rows?.filter((row) => row.errors.length) ?? [];
  const hostel = community.type === "hostel";

  async function read(file: File | undefined) {
    setRows(undefined);
    setProblem(undefined);
    if (!file) return;
    if (file.size > MAX_BYTES) return setProblem(t("import.tooBig"));
    const sheet = checkSheet(await file.text(), { type: community.type, units, today });
    if (sheet.ok) setRows(sheet.rows);
    else setProblem(sheet.error);
  }

  const send = () =>
    start(async () => {
      setProblem(undefined);
      const made: Slip[] = [];
      for (let i = 0; i < clean.length; i += BATCH) {
        const batch = clean.slice(i, i + BATCH);
        const result = await importInvites({ community: community.id, rows: batch.map((row) => row.clean) });
        if (!result.ok) {
          // Links already made are shown, since they cannot be shown again. The rest stay in the list.
          setProblem(made.length ? t("import.partly", { n: made.length }) : failureText(result));
          setRows(rows?.filter((row) => !clean.slice(0, i).includes(row)));
          return setSlips(made);
        }
        made.push(...batch.map((row, index) => ({ name: row.cells[0], place: `${row.cells[1]} ${row.cells[2]}`, code: result.data[index] })));
      }
      setSlips(made);
      setRows(undefined);
    });

  return (
    <div className="grid gap-6">
      <div className="grid gap-4 print:hidden">
        <BackLink href={`/c/${community.slug}/settings/people`}>{t("nav.people")}</BackLink>
        <h1 className="type-title">{t("import.title")}</h1>
        {slips.length === 0 && (
          <ol className="grid max-w-prose list-decimal gap-4 pl-5">
            <li>
              <span className="mb-2 block">{t("import.step1")}</span>
              <Button variant="outline" onClick={() => download("habitato-people.csv", [[...COLUMNS], ["Example Person", units[0]?.block ?? "", units[0]?.name ?? "", hostel ? "student" : "tenant", ""]])}>
                <Download aria-hidden="true" />{t("import.template")}
              </Button>
            </li>
            <li>{t(hostel ? "import.step2Hostel" : "import.step2")}</li>
            <li>
              <Field label={t("import.step3")}>
                {(control) => <Input {...control} type="file" disabled={!ready} accept=".csv,text/csv" className="h-auto" onChange={(event) => { void read(event.target.files?.[0]); event.target.value = ""; }} />}
              </Field>
            </li>
          </ol>
        )}
        <FormError>{problem}</FormError>
      </div>

      {rows && (
        <section className="grid gap-4 print:hidden" aria-label={t("import.check")}>
          <p role="status" className="text-lg font-semibold">
            {bad.length === 0 ? t("import.allGood", { n: rows.length }) : t(bad.length === 1 ? "import.oneBad" : "import.someBad", { n: bad.length, of: rows.length })}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={send} disabled={pending || clean.length === 0}>{pending ? t("form.sending") : t("import.make", { n: clean.length })}</Button>
            {bad.length > 0 && <p className="text-sm text-muted-foreground">{t("import.badHint")}</p>}
          </div>
          <div className="overflow-x-auto rounded-md border bg-card" tabIndex={0} role="group" aria-label={t("import.check")}>
            <table className="w-full text-left text-sm">
              <thead><tr className="border-b">{["line", ...COLUMNS].map((column) => <th key={column} scope="col" className="px-3 py-2 font-semibold whitespace-nowrap">{t(`import.column.${column as "line"}`)}</th>)}</tr></thead>
              <tbody>
                {[...bad, ...clean].map((row) => (
                  <Row key={row.line} row={row} />
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {slips.length > 0 && (
        <section aria-label={t("import.slips")} className="grid gap-4">
          <div className="grid gap-3 print:hidden">
            <p role="status" className="text-lg font-semibold">{t("import.done", { n: slips.length })}</p>
            <p>{t("import.once")}</p>
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => window.print()}><Printer aria-hidden="true" />{t("import.print")}</Button>
              <Button variant="outline" onClick={() => download("habitato-links.csv", [["name", "place", "link"], ...slips.map((slip) => [slip.name, slip.place, joinLink(window.location.origin, slip.code)])])}>
                <Download aria-hidden="true" />{t("import.save")}
              </Button>
            </div>
          </div>
          <ul className="grid gap-3 sm:grid-cols-2 print:block">
            {slips.map((slip) => (
              <li key={slip.code} className="flex items-center gap-4 rounded-md border bg-sheet p-4 text-sheet-ink print:inline-flex print:h-[59mm] print:w-1/2 print:break-inside-avoid print:rounded-none print:border-dashed print:px-[8mm]">
                <Qr value={joinLink(window.location.origin, slip.code)} label={t("invite.qr", { community: community.name })} className="w-28 shrink-0 print:w-[38mm]" />
                <span className="min-w-0 text-sm">
                  <span className="block text-base font-semibold break-words">{slip.name}</span>
                  <span className="block">{slip.place}</span>
                  <span className="mt-1 block">{t("import.slip", { community: community.name })}</span>
                  <span className="mt-1 block font-mono font-semibold">{showCode(slip.code)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Row({ row }: { row: CheckedRow }) {
  const bad = row.errors.length > 0;
  return (
    <>
      <tr className={bad ? "bg-status-late-bg text-status-late" : "border-b"}>
        <td className="px-3 py-2">{row.line}</td>
        {row.cells.map((cell, index) => <td key={index} className="px-3 py-2 whitespace-nowrap">{cell || <span aria-hidden="true">·</span>}</td>)}
      </tr>
      {bad && <tr className="border-b bg-status-late-bg text-status-late"><td /><td colSpan={5} className="px-3 pb-2 font-semibold">{row.errors.join(" ")}</td></tr>}
    </>
  );
}
