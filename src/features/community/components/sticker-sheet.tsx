"use client";

import { useState } from "react";
import { Printer } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { Logo } from "@/components/brand/logo";
import { Check, Field } from "@/components/form/field";
import { Qr } from "@/components/qr";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import type { Place } from "../places";

const PER_PAGE = 8;
const SHOWN = 3;

type Sticker = Pick<Place, "id" | "kind" | "label" | "blockId" | "block"> & { token: string };

/** A4, eight to a page. On screen only the first pages are drawn; printing draws them all. */
export function StickerSheet({ slug, community, type, origin, places }: { slug: string; community: string; type: CommunityType; origin: string; places: Sticker[] }) {
  const [block, setBlock] = useState("all");
  const [units, setUnits] = useState(false);
  const blocks = places.filter((place) => place.kind === "block");
  const chosen = places.filter((place) => (units || place.kind !== "unit") && (block === "all" || (block === "shared" ? !place.blockId : place.blockId === block)));
  const pages = Array.from({ length: Math.ceil(chosen.length / PER_PAGE) }, (_, index) => chosen.slice(index * PER_PAGE, (index + 1) * PER_PAGE));
  return (
    <div className="grid gap-6 print:block">
      <div className="grid gap-4 print:hidden">
        <BackLink href={`/c/${slug}/settings`}>{t("nav.settings")}</BackLink>
        <h1 className="type-title">{t("sticker.title")}</h1>
        <p className="max-w-prose">{t("sticker.body")}</p>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
          <Field label={t("sticker.where")} className="min-w-56">
            {(control) => (
              <NativeSelect {...control} value={block} onChange={(event) => setBlock(event.target.value)}>
                <option value="all">{t("sticker.everywhere")}</option>
                {places.some((place) => !place.blockId) && <option value="shared">{t("sticker.shared")}</option>}
                {blocks.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Check label={t("sticker.units", { units: t(`words.${type}.units`) })} checked={units} onChange={(event) => setUnits(event.target.checked)} />
          <Button onClick={() => window.print()} disabled={chosen.length === 0}><Printer aria-hidden="true" />{t("sticker.print")}</Button>
        </div>
        <p role="status" className="text-sm text-muted-foreground">
          {t(pages.length === 1 ? "sticker.countOne" : "sticker.count", { n: chosen.length, pages: pages.length })}
          {pages.length > SHOWN && ` ${t("sticker.preview", { n: SHOWN })}`}
        </p>
      </div>
      {chosen.length === 0 && <Message title={t("sticker.none")} body={t("sticker.noneBody")} className="mx-0" />}
      {pages.map((page, index) => (
        <ul key={index} className={`grid gap-3 sm:grid-cols-2 print:grid! print:h-[296mm] print:grid-cols-2 print:grid-rows-4 print:gap-0 print:not-last:break-after-page ${index >= SHOWN ? "hidden" : ""}`}>
          {page.map((place) => (
            <li key={place.id} className="flex items-center gap-4 rounded-md border border-dashed bg-sheet p-4 text-sheet-ink print:rounded-none print:px-[7mm] print:py-0">
              <Qr value={`${origin}/q/${place.token}`} label={t("sticker.qr", { place: place.label })} className="w-32 shrink-0 print:w-[48mm]" />
              <span className="grid min-w-0 gap-1">
                <span className="text-lg leading-tight font-bold break-words">{place.label}</span>
                <span className="text-sm">{t("sticker.call")}</span>
                <span className="text-xs">{community}</span>
                <Logo on="sheet" className="mt-1 text-base" />
              </span>
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}
