"use client";

import { useState, useTransition } from "react";
import { Printer } from "lucide-react";
import { BackLink } from "@/components/back-link";
import { Logo } from "@/components/brand/logo";
import { Field, FormError } from "@/components/form/field";
import { Qr } from "@/components/qr";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { createPoster } from "../actions";
import { joinLink, showCode } from "../codes";
import type { Community, Option } from "./people-screen";

export function PosterMaker({ community, blocks }: { community: Community; blocks: Option[] }) {
  const [block, setBlock] = useState("");
  const [made, setMade] = useState<{ code: string; block: string | null }>();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const unit = t(`words.${community.type}.unit`);
  const make = () =>
    start(async () => {
      setProblem(undefined);
      const result = await createPoster({ community: community.id, block: block || null });
      if (result.ok) setMade({ code: result.data.code, block: blocks.find((item) => item.id === block)?.name ?? null });
      else setProblem(failureText(result));
    });
  return (
    <div className="grid gap-6">
      <div className="grid gap-4 print:hidden">
        <BackLink href={`/c/${community.slug}/settings/people`}>{t("nav.people")}</BackLink>
        <h1 className="type-title">{t("poster.title")}</h1>
        <p className="max-w-prose">{t("poster.body", { unit })}</p>
        <div className="flex flex-wrap items-end gap-3">
          <Field label={t("words.block")} className="min-w-56">
            {(control) => (
              <NativeSelect {...control} value={block} onChange={(event) => { setBlock(event.target.value); setMade(undefined); }}>
                <option value="">{t("people.wholeCommunity")}</option>
                {blocks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </NativeSelect>
            )}
          </Field>
          {made
            ? <Button onClick={() => window.print()}><Printer aria-hidden="true" />{t("poster.print")}</Button>
            : <Button onClick={make} disabled={pending}>{t(pending ? "form.sending" : "poster.make")}</Button>}
        </div>
        <FormError>{problem}</FormError>
        {made && <p role="status" className="text-sm text-muted-foreground">{t("poster.once")}</p>}
      </div>
      {made && (
        <section aria-label={t("people.poster")} className="mx-auto grid w-full max-w-xl content-center justify-items-center gap-6 rounded-md border bg-sheet px-6 py-10 text-center text-sheet-ink print:h-[296mm] print:max-w-none print:border-0 print:px-[25mm]">
          <Logo on="sheet" className="text-2xl" />
          <h2 className="type-display">{made.block ? t("poster.headBlock", { block: made.block }) : community.name}</h2>
          <p className="text-xl">{t("poster.line", { community: community.name })}</p>
          <Qr value={joinLink(window.location.origin, made.code)} label={t("invite.qr", { community: community.name })} className="w-full max-w-72 print:max-w-[90mm]" />
          <p className="text-lg">{t("poster.how", { unit })}</p>
          <p className="text-lg">{t("poster.code")} <span className="block font-mono text-2xl font-semibold">{showCode(made.code)}</span></p>
        </section>
      )}
    </div>
  );
}
