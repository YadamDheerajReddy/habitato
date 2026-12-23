"use client";

import { useState } from "react";
import { Field } from "@/components/form/field";
import { NativeSelect } from "@/components/ui/native-select";
import { t } from "@/lib/i18n";
import type { ReportPlace } from "../types";

type Props = { places: ReportPlace[]; home: string | null; value: string; onChange: (id: string) => void; error?: string };

/** One tap for home and shared places. Inside a block, a second list with its floors and flats. */
export function PlacePicker({ places, home, value, onChange, error }: Props) {
  const current = places.find((place) => place.id === value);
  const [block, setBlock] = useState(current && current.id !== home ? (current.blockId ?? "") : "");
  const top = places.filter((place) => !place.blockId || place.kind === "block");
  const homePlace = places.find((place) => place.id === home);
  const inside = places.filter((place) => place.blockId === block && place.kind !== "block");
  const shared = inside.filter((place) => place.kind !== "unit");
  const floors = [...new Set(inside.filter((place) => place.kind === "unit").map((place) => place.floor ?? ""))];
  const pickTop = (id: string) => {
    const isBlock = top.some((place) => place.id === id && place.kind === "block");
    setBlock(isBlock ? id : "");
    onChange(id);
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={t("report.where")} error={error}>
        {(control) => (
          <NativeSelect {...control} value={block || value} onChange={(event) => pickTop(event.target.value)}>
            <option value="" disabled>{t("form.choose")}</option>
            {homePlace && <option value={homePlace.id}>{t("report.home", { place: homePlace.label })}</option>}
            {top.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
          </NativeSelect>
        )}
      </Field>
      {block && inside.length > 0 && (
        <Field label={t("report.whereInside", { block: places.find((place) => place.id === block)?.name ?? "" })}>
          {(control) => (
            <NativeSelect {...control} value={value} onChange={(event) => onChange(event.target.value)}>
              <option value={block}>{t("report.wholeBlock")}</option>
              {shared.map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
              {floors.map((floor) => {
                const options = inside.filter((place) => place.kind === "unit" && (place.floor ?? "") === floor).map((place) => <option key={place.id} value={place.id}>{place.name}</option>);
                return floor ? <optgroup key={floor} label={floor}>{options}</optgroup> : options;
              })}
            </NativeSelect>
          )}
        </Field>
      )}
    </div>
  );
}
