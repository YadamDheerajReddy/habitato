"use client";

import { useEffect, useId, useState } from "react";
import { FlaskConical } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n";
import { checkChain, reseal, type LedgerEntry } from "../chain";
import { EntryMarks } from "./verify";

/** Lets anyone change a copy in their own browser and watch the chain break. It has no way to reach the real history. */
export function Tamper({ entries, lines }: { entries: LedgerEntry[]; lines: Record<number, string> }) {
  const id = useId();
  const [copy, setCopy] = useState(entries);
  const [chosen, setChosen] = useState(entries[Math.min(1, entries.length - 1)]?.seq ?? 1);
  const [broken, setBroken] = useState<number | null>(null);
  useEffect(() => {
    let current = true;
    void checkChain(copy).then((result) => { if (current) setBroken(result.firstBroken); });
    return () => { current = false; };
  }, [copy]);
  const entry = copy.find((item) => item.seq === chosen);
  const touched = copy.some((item, at) => item.payload !== entries[at].payload || item.hash !== entries[at].hash);
  if (!entry) return null;
  return (
    <section aria-label={t("ledger.copyTitle")} className="grid gap-4 rounded-md border-2 border-dashed border-control bg-card p-4">
      <div className="grid gap-1">
        <h3 className="flex items-center gap-2 font-semibold"><FlaskConical aria-hidden="true" className="size-5 shrink-0" />{t("ledger.copyTitle")}</h3>
        <p className="text-muted-foreground">{t("ledger.copyBody")}</p>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-entry`}>{t("ledger.choose")}</Label>
        <NativeSelect id={`${id}-entry`} value={chosen} onChange={(event) => setChosen(Number(event.target.value))}>
          {copy.map((item) => <option key={item.seq} value={item.seq}>{t("ledger.entry", { n: item.seq })}{lines[item.seq] ? `: ${lines[item.seq]}` : ""}</option>)}
        </NativeSelect>
      </div>
      <div className="grid gap-2">
        <Label htmlFor={`${id}-text`}>{t("ledger.change")}</Label>
        <Textarea id={`${id}-text`} value={entry.payload} spellCheck={false} className="type-code break-all"
          onChange={(event) => setCopy(copy.map((item) => (item.seq === chosen ? { ...item, payload: event.target.value } : item)))} />
      </div>
      <EntryMarks count={copy.length} broken={broken} quick />
      <div role="status" className="grid gap-1">
        {!touched ? <p>{t("ledger.untouched")}</p>
          : broken ? <><p className="font-semibold text-late">{t("ledger.broken", { n: broken })}</p><p className="text-sm text-muted-foreground">{t("ledger.coverHint")}</p></>
          : <><p className="font-semibold">{t("ledger.covered")}</p><p className="text-sm text-muted-foreground">{t("ledger.coveredBody")}</p></>}
      </div>
      <div className="flex flex-wrap gap-2">
        {touched && broken !== null && <Button variant="outline" onClick={() => void reseal(copy, broken).then(setCopy)}>{t("ledger.cover", { n: broken })}</Button>}
        {touched && <Button variant="ghost" onClick={() => setCopy(entries)}>{t("ledger.startAgain")}</Button>}
      </div>
    </section>
  );
}
