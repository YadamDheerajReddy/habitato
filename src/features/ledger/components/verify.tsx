"use client";

import { useState, type ReactNode } from "react";
import { Check, Copy, ShieldAlert, ShieldCheck, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { useReady } from "@/lib/use-ready";
import type { LedgerAnswer } from "../actions";
import { checkChain, type LedgerEntry } from "../chain";
import { Tamper } from "./tamper";

type Done = { entries: LedgerEntry[]; fingerprints: string[]; broken: number | null; ok: boolean; at: string };

/** Ticks appear one after another, quickly, and never for more than about a second. */
export function EntryMarks({ count, broken, quick }: { count: number; broken: number | null; quick?: boolean }) {
  const pause = Math.min(60, 900 / Math.max(1, count));
  return (
    <ol aria-hidden="true" className="flex flex-wrap gap-2">
      {Array.from({ length: count }, (_, at) => {
        const bad = broken !== null && at + 1 >= broken;
        return (
          <li key={at} className={cn("flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-semibold tabular-nums", bad ? "bg-status-late-bg text-status-late" : "bg-status-ok-bg text-status-ok", !quick && "mark-in")}
            style={quick ? undefined : { animationDelay: `${Math.round(at * pause)}ms` }}>
            {bad ? <X className="size-3.5" /> : <Check className="size-3.5" />}{at + 1}
          </li>
        );
      })}
    </ol>
  );
}

/** The history's heading with its Verify button, and what the check found. */
export function Verify({ code, load, lines, children }: {
  code: string; load: () => Promise<LedgerAnswer>; /** What each entry says, by its number. */ lines: Record<number, string>; /** The history heading. */ children: ReactNode;
}) {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [problem, setProblem] = useState("");
  const [result, setResult] = useState<Done | null>(null);
  const [part, setPart] = useState<"maths" | "copy" | null>(null);
  const ready = useReady();

  async function verify() {
    setState("busy");
    setProblem("");
    setPart(null);
    try {
      const answer = await load();
      if (!answer.ok) { setProblem(failureText(answer)); setResult(null); }
      else {
        const { entries, intact, firstBroken } = answer.data;
        const here = await checkChain(entries);
        const found = [firstBroken, here.firstBroken].filter((seq) => seq !== null);
        const broken = found.length ? Math.min(...found) : null;
        setResult({ entries, fingerprints: here.fingerprints, broken, ok: intact && broken === null && entries.length > 0, at: new Date().toISOString() });
      }
    } catch {
      setProblem(t("ledger.noAnswer"));
      setResult(null);
    }
    setState("done");
  }

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {children}
        <Button variant="outline" disabled={!ready || state === "busy"} onClick={() => void verify()}><ShieldCheck aria-hidden="true" />{t(state === "busy" ? "ledger.checking" : "ledger.verify")}</Button>
      </div>
      <div role="status" className="empty:hidden">
        {problem && <p className="font-semibold text-late">{problem}</p>}
        {result && state !== "busy" && (
          <p className={cn("flex items-start gap-2 rounded-md px-4 py-3 font-semibold", result.ok ? "bg-status-ok-bg text-status-ok" : "bg-status-late-bg text-status-late")}>
            {result.ok ? <ShieldCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" /> : <ShieldAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />}
            <span>{result.ok ? t(result.entries.length === 1 ? "ledger.intactOne" : "ledger.intact", { n: result.entries.length }) : result.broken ? t("ledger.broken", { n: result.broken }) : t("ledger.empty")}</span>
          </p>
        )}
      </div>
      {result && state !== "busy" && (
        <>
          <EntryMarks key={result.at} count={result.entries.length} broken={result.broken} />
          {!result.ok && <Report code={code} result={result} />}
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" aria-expanded={part === "maths"} onClick={() => setPart(part === "maths" ? null : "maths")}>{t(part === "maths" ? "ledger.hideMaths" : "ledger.showMaths")}</Button>
            <Button variant="ghost" aria-expanded={part === "copy"} onClick={() => setPart(part === "copy" ? null : "copy")}>{t(part === "copy" ? "ledger.closeCopy" : "ledger.tryCopy")}</Button>
          </div>
          {part === "maths" && <Maths result={result} lines={lines} />}
          {part === "copy" && <Tamper entries={result.entries} lines={lines} />}
        </>
      )}
    </div>
  );
}

function Maths({ result, lines }: { result: Done; lines: Record<number, string> }) {
  return (
    <section aria-label={t("ledger.maths")} className="grid gap-4 rounded-md border bg-card p-4">
      <p>{t("ledger.mathsBody")}</p>
      <ol className="grid gap-4 divide-y">
        {result.entries.map((entry, at) => {
          const same = entry.hash === result.fingerprints[at];
          return (
            <li key={at} className="grid gap-2 pt-4 first:pt-0">
              <h3 className="font-semibold">{t("ledger.entry", { n: entry.seq })}{lines[entry.seq] ? `: ${lines[entry.seq]}` : ""}</h3>
              <dl className="grid gap-2 text-sm">
                <div><dt className="text-muted-foreground">{t("ledger.text")}</dt><dd className="type-code break-all whitespace-pre-wrap">{entry.payload}</dd></div>
                <div><dt className="text-muted-foreground">{t("ledger.stored")}</dt><dd className="type-code break-all">{entry.hash}</dd></div>
                <div><dt className="text-muted-foreground">{t("ledger.workedOut")}</dt><dd className="type-code break-all">{result.fingerprints[at]}</dd></div>
              </dl>
              <p className={cn("flex items-center gap-1.5 text-sm font-semibold", same ? "text-status-ok" : "text-late")}>
                {same ? <Check aria-hidden="true" className="size-4" /> : <X aria-hidden="true" className="size-4" />}{t(same ? "ledger.same" : "ledger.different")}
              </p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Enough for a committee to look into it, and nothing anyone wrote. */
function Report({ code, result }: { code: string; result: Done }) {
  const [copied, setCopied] = useState(false);
  const at = result.entries.findIndex((entry) => entry.seq === result.broken);
  const text = [
    t("ledger.reportTitle", { code }), t("ledger.reportTime", { time: result.at }),
    result.broken ? t("ledger.broken", { n: result.broken }) : t("ledger.empty"), t("ledger.reportCount", { n: result.entries.length }),
    ...(at >= 0 ? [`${t("ledger.stored")}: ${result.entries[at].hash}`, `${t("ledger.workedOut")}: ${result.fingerprints[at]}`] : []),
  ].join("\n");
  return (
    <div className="grid justify-items-start gap-3">
      <p>{t("ledger.reportBody")}</p>
      <pre tabIndex={0} aria-label={t("ledger.report")} className="type-code w-full overflow-x-auto rounded-md border bg-card p-4 whitespace-pre-wrap break-all select-all">{text}</pre>
      <Button onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setCopied(false); /* The text is on screen and can be selected by hand. */ } }}>
        <Copy aria-hidden="true" />{t(copied ? "ledger.copied" : "ledger.copyReport")}
      </Button>
    </div>
  );
}
