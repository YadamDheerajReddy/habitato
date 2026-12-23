"use client";

import { useState } from "react";
import { Field } from "@/components/form/field";
import { NativeSelect } from "@/components/ui/native-select";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";

export type Unit = { id: string; name: string; floor: string | null; block: string };

type Props = { units: Unit[]; type: CommunityType; value: string; onChange: (id: string) => void; error?: string };

/** Block first, then the flat, grouped by floor. A single block is chosen already. */
export function UnitPicker({ units, type, value, onChange, error }: Props) {
  const blocks = [...new Set(units.map((unit) => unit.block))];
  const [picked, setPicked] = useState(() => units.find((unit) => unit.id === value)?.block ?? (blocks.length === 1 ? blocks[0] : ""));
  const inside = units.filter((unit) => unit.block === picked);
  const floors = [...new Set(inside.map((unit) => unit.floor ?? ""))];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("words.block")}>
        {(control) => (
          <NativeSelect
            {...control}
            value={picked}
            onChange={(event) => {
              setPicked(event.target.value);
              onChange("");
            }}
          >
            <option value="" disabled>{t("form.choose")}</option>
            {blocks.map((block) => <option key={block}>{block}</option>)}
          </NativeSelect>
        )}
      </Field>
      <Field label={t(`words.${type}.Unit`)} error={error}>
        {(control) => (
          <NativeSelect {...control} value={value} disabled={!picked} onChange={(event) => onChange(event.target.value)}>
            <option value="" disabled>{t("form.choose")}</option>
            {floors.map((floor) => {
              const options = inside.filter((unit) => (unit.floor ?? "") === floor).map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>);
              return floor ? <optgroup key={floor} label={floor}>{options}</optgroup> : options;
            })}
          </NativeSelect>
        )}
      </Field>
    </div>
  );
}
