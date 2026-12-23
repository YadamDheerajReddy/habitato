"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { Blocks } from "@/components/elevation/blocks";
import { Choice, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { InviteShare } from "@/features/members/components/invite-share";
import { createPoster } from "@/features/members/actions";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { setUpCommunity } from "../actions";
import { suggestPrefix, suggestSlug } from "../names";
import { setupSchema } from "../schema";
import { BlockFields, emptyBlock, readBlock, type DraftBlock } from "./block-fields";

const STEPS = 4;

export function SetupWizard() {
  const [step, setStep] = useState(1);
  const [type, setType] = useState<CommunityType>();
  const [name, setName] = useState("");
  // Null means "follow the suggestion". Once edited, the person's own text stays.
  const [ownSlug, setOwnSlug] = useState<string | null>(null);
  const [ownPrefix, setOwnPrefix] = useState<string | null>(null);
  const [blocks, setBlocks] = useState<(DraftBlock & { key: number })[]>([{ ...emptyBlock, key: 0 }]);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [slugTaken, setSlugTaken] = useState<string>();
  const [made, setMade] = useState<{ id: string; slug: string }>();
  const [pending, start] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const first = useRef(true);

  // Moves the reader to the new step, so nobody is left at the bottom of the old one.
  useEffect(() => {
    if (first.current) first.current = false;
    else heading.current?.focus();
  }, [step]);

  const slug = ownSlug ?? suggestSlug(name);
  const prefix = ownPrefix ?? suggestPrefix(name);
  const shape = setupSchema.shape;
  const nameOk = shape.name.safeParse(name).success;
  const slugOk = shape.slug.safeParse(slug).success;
  const prefixOk = shape.prefix.safeParse(prefix).success;
  const names = blocks.map((block) => block.name.trim());
  const isTaken = (index: number) => names[index] !== "" && names.indexOf(names[index]) !== index;
  const read = blocks.map(readBlock);
  const good = read.flatMap((result) => (result.success ? [result.data] : []));

  const go = (to: number) => {
    setTried(false);
    setProblem(undefined);
    setStep(to);
  };

  function next() {
    setTried(true);
    if (step === 1 && type) go(2);
    if (step === 2 && nameOk && slugOk && prefixOk && slug !== slugTaken) go(3);
    if (step === 3 && type && good.length === blocks.length && !blocks.some((_, index) => isTaken(index))) {
      setProblem(undefined);
      start(async () => {
        const result = await setUpCommunity({ type, name, slug, prefix, blocks: good });
        if (result.ok) {
          setMade(result.data);
          return go(4);
        }
        if (result.code === "SLUG_TAKEN") {
          setSlugTaken(slug);
          setStep(2);
          return setTried(true);
        }
        setProblem(failureText(result));
      });
    }
  }

  const unit = type ? t(`words.${type}.unit`) : "";
  const total = good.reduce((sum, block) => sum + block.floors * block.per_floor, 0);
  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <p className="text-sm text-muted-foreground">{t("setup.step", { n: step, of: STEPS })}</p>
        <h1 ref={heading} tabIndex={-1} className="type-title outline-none">
          {step === 4 ? t("setup.done", { community: name }) : t(`setup.title${step as 1 | 2 | 3}`)}
        </h1>
      </div>

      {step === 1 && (
        <Choice
          legend={t("setup.type")}
          name="type"
          value={type}
          onChange={setType}
          error={tried && !type ? t("form.chooseOne") : undefined}
          options={[
            { value: "gated_community", label: t("communityType.gated_community"), hint: t("setup.gatedHint") },
            { value: "hostel", label: t("communityType.hostel"), hint: t("setup.hostelHint") },
          ]}
        />
      )}

      {step === 2 && type && (
        <div className="grid gap-4">
          <Field label={t(`words.${type}.communityName`)} error={tried && !nameOk ? t("setup.nameError") : undefined}>
            {(control) => <Input {...control} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}
          </Field>
          <Field
            label={t("setup.slug")}
            hint={t("setup.slugHint", { slug: slug || "..." })}
            error={slug && slug === slugTaken ? t("errors.SLUG_TAKEN") : tried && !slugOk ? t("setup.slugError") : undefined}
          >
            {(control) => <Input {...control} value={slug} maxLength={80} autoCapitalize="none" spellCheck={false} onChange={(event) => setOwnSlug(event.target.value.toLowerCase().replace(/\s/g, "-"))} />}
          </Field>
          <Field label={t("setup.prefix")} hint={t("setup.prefixHint", { prefix: prefix || "..." })} error={tried && !prefixOk ? t("setup.prefixError") : undefined}>
            {(control) => <Input {...control} value={prefix} maxLength={5} autoCapitalize="characters" spellCheck={false} className="max-w-32 font-mono" onChange={(event) => setOwnPrefix(event.target.value.toUpperCase())} />}
          </Field>
        </div>
      )}

      {step === 3 && type && (
        <div className="grid gap-6">
          <Blocks
            label={t("setup.drawing", { n: good.length })}
            blocks={blocks.map((block, index) => {
              const result = read[index];
              return { name: block.name, floors: result.success ? result.data.floors : clamp(block.floors, 60), columns: result.success ? result.data.per_floor : clamp(block.perFloor, 40) };
            })}
          />
          <p role="status" className="text-sm text-muted-foreground">{t("setup.total", { n: total, units: t(`words.${type}.units`) })}</p>
          <ul className="grid gap-6">
            {blocks.map((block, index) => (
              <li key={block.key} className="grid gap-2">
                <BlockFields type={type} block={block} showErrors={tried} taken={isTaken(index)}
                  onChange={(changed) => setBlocks(blocks.map((item, at) => (at === index ? { ...changed, key: item.key } : item)))} />
                {blocks.length > 1 && (
                  <Button variant="ghost" className="justify-self-start" onClick={() => setBlocks(blocks.filter((_, at) => at !== index))}>
                    <Trash2 aria-hidden="true" />{t("setup.removeBlock", { name: block.name || String(index + 1) })}
                  </Button>
                )}
              </li>
            ))}
          </ul>
          {blocks.length < 30 && (
            <Button variant="outline" className="justify-self-start"
              onClick={() => setBlocks([...blocks, { ...blocks[blocks.length - 1], name: "", key: Math.max(...blocks.map((block) => block.key)) + 1 }])}>
              <Plus aria-hidden="true" />{t("setup.addBlock")}
            </Button>
          )}
          <p className="text-sm text-muted-foreground">{t("setup.numbering", { Units: t(`words.${type}.Units`) })}</p>
        </div>
      )}

      {step === 4 && made && type && <Done made={made} type={type} name={name} unit={unit} />}

      <FormError>{problem}</FormError>
      {step < 4 && (
        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={next} disabled={pending}>{t(pending ? "setup.making" : step === 3 ? "setup.make" : "form.next")}</Button>
          {step > 1 && <Button size="lg" variant="ghost" onClick={() => go(step - 1)} disabled={pending}>{t("form.back")}</Button>}
        </div>
      )}
    </div>
  );
}

/** Lets the drawing follow half-typed numbers without ever going wild. */
const clamp = (text: string, max: number) => Math.min(max, Math.max(1, Math.trunc(Number(text)) || 1));

function Done({ made, type, name, unit }: { made: { id: string; slug: string }; type: CommunityType; name: string; unit: string }) {
  const [code, setCode] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const base = `/c/${made.slug}`;
  const make = () =>
    start(async () => {
      const result = await createPoster({ community: made.id, block: null });
      if (result.ok) setCode(result.data.code);
      else setProblem(failureText(result));
    });
  return (
    <div className="grid gap-8">
      <p>{t("setup.doneBody")}</p>
      <section className="grid justify-items-start gap-3">
        <h2 className="type-section">{t("setup.peopleTitle")}</h2>
        <p>{t("setup.peopleBody")}</p>
        <Button size="lg" asChild><Link href={`${base}/settings/people`}>{t("setup.people")}</Link></Button>
      </section>
      <section className="grid justify-items-start gap-3 border-t pt-6">
        <h2 className="type-section">{t("setup.linkTitle")}</h2>
        <p>{t("setup.linkBody", { unit })}</p>
        {code ? <InviteShare code={code} community={name} type={type} /> : <Button variant="outline" onClick={make} disabled={pending}>{t(pending ? "form.sending" : "setup.link")}</Button>}
        <FormError>{problem}</FormError>
      </section>
      <section className="grid justify-items-start gap-3 border-t pt-6">
        <h2 className="type-section">{t("home.stickers")}</h2>
        <p>{t("home.stickersBody")}</p>
        <Button variant="outline" asChild><Link href={`${base}/settings/stickers`}>{t("setup.stickers")}</Link></Button>
      </section>
      <Link href={base} className="inline-flex min-h-11 items-center justify-self-start font-semibold text-ring underline underline-offset-4">{t("setup.open", { community: name })}</Link>
    </div>
  );
}
