"use client";

import { Field } from "@/components/form/field";
import { Input } from "@/components/ui/input";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { blockSchema } from "../schema";

/** What is in the boxes, before it is known to be sound. */
export type DraftBlock = { name: string; floors: string; perFloor: string };
export const emptyBlock: DraftBlock = { name: "", floors: "", perFloor: "" };

export const readBlock = (draft: DraftBlock) =>
  blockSchema.safeParse({ name: draft.name, floors: Number(draft.floors), per_floor: Number(draft.perFloor) });

type Props = { type: CommunityType; block: DraftBlock; onChange: (block: DraftBlock) => void; showErrors: boolean; taken?: boolean };

export function BlockFields({ type, block, onChange, showErrors, taken }: Props) {
  const parsed = readBlock(block);
  const bad = (field: string) => showErrors && !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === field);
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-[2fr_1fr_1fr]">
      <Field label={t("setup.blockName")} className="col-span-2 sm:col-span-1" error={bad("name") ? t("setup.blockNameError") : showErrors && taken ? t("setup.blockTaken") : undefined}>
        {(control) => <Input {...control} value={block.name} maxLength={80} placeholder={t("setup.blockExample")} onChange={(event) => onChange({ ...block, name: event.target.value })} />}
      </Field>
      <Field label={t("setup.floors")} error={bad("floors") ? t("setup.floorsError") : undefined}>
        {(control) => <Input {...control} inputMode="numeric" maxLength={2} value={block.floors} onChange={(event) => onChange({ ...block, floors: event.target.value })} />}
      </Field>
      <Field label={t(`words.${type}.perFloor`)} error={bad("per_floor") ? t("setup.perFloorError") : undefined}>
        {(control) => <Input {...control} inputMode="numeric" maxLength={2} value={block.perFloor} onChange={(event) => onChange({ ...block, perFloor: event.target.value })} />}
      </Field>
    </div>
  );
}
