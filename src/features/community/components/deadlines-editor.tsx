"use client";

import { useId, useState } from "react";
import { FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import type { Priority } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { changeDeadlines } from "../actions";
import { toMinutes, toSpan, type Span } from "../names";
import { deadlinesSchema } from "../schema";
import { useSave } from "./use-save";

type Draft = { amount: string; unit: Span["unit"] };
const draft = (minutes: number): Draft => {
  const span = toSpan(minutes);
  return { amount: String(span.amount), unit: span.unit };
};
const read = ({ amount, unit }: Draft) => toMinutes({ amount: Number(amount), unit });

export function DeadlinesEditor({ community, rows }: { community: string; rows: { priority: Priority; reply: number; fix: number }[] }) {
  const [drafts, setDrafts] = useState(() => rows.map((row) => ({ priority: row.priority, reply: draft(row.reply), fix: draft(row.fix) })));
  const { pending, problem, setProblem, save } = useSave();
  const set = (index: number, key: "reply" | "fix", value: Draft) => setDrafts(drafts.map((row, at) => (at === index ? { ...row, [key]: value } : row)));
  return (
    <form className="grid gap-4" noValidate onSubmit={(event) => {
      event.preventDefault();
      const input = { community, rows: drafts.map((row) => ({ priority: row.priority, reply: read(row.reply), fix: read(row.fix) })) };
      const parsed = deadlinesSchema.safeParse(input);
      if (parsed.success) return save(() => changeDeadlines(parsed.data));
      const at = drafts[Number(parsed.error.issues[0]?.path[1])];
      setProblem(t("deadlines.error", { priority: at ? t(`priority.${at.priority}`) : "" }));
    }}>
      <p className="max-w-prose text-muted-foreground">{t("deadlines.intro")}</p>
      <ul className="divide-y rounded-md border bg-card">
        {drafts.map((row, index) => (
          <li key={row.priority} className="grid gap-3 px-4 py-4 lg:grid-cols-[8rem_1fr_1fr] lg:items-center">
            <h2 className="font-semibold">{t(`priority.${row.priority}`)}</h2>
            <SpanField label={t("deadlines.reply")} value={row.reply} onChange={(value) => set(index, "reply", value)} />
            <SpanField label={t("deadlines.fix")} value={row.fix} onChange={(value) => set(index, "fix", value)} />
          </li>
        ))}
      </ul>
      <FormError>{problem}</FormError>
      <Button type="submit" className="justify-self-start" disabled={pending}>{t(pending ? "form.sending" : "form.save")}</Button>
    </form>
  );
}

function SpanField({ label, value, onChange }: { label: string; value: Draft; onChange: (value: Draft) => void }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid grid-cols-[1fr_5rem_7.5rem] items-center gap-2">
      <span id={id} className="text-sm">{label}</span>
      <Input aria-label={t("deadlines.amount")} inputMode="numeric" maxLength={6} value={value.amount} onChange={(event) => onChange({ ...value, amount: event.target.value })} />
      <NativeSelect aria-label={t("deadlines.unit")} value={value.unit} onChange={(event) => onChange({ ...value, unit: event.target.value as Span["unit"] })}>
        {(["minutes", "hours", "days"] as const).map((unit) => <option key={unit} value={unit}>{t(`deadlines.${unit}`)}</option>)}
      </NativeSelect>
    </div>
  );
}
