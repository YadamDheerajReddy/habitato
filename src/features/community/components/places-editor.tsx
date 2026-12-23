"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, ChevronDown, ChevronRight, DoorOpen, Pencil, Plus, Printer } from "lucide-react";
import { Check, Choice, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { addBlock, addPlace, changePlace, movePlace, removePlace } from "../actions";
import type { Place } from "../places";
import { BlockFields, emptyBlock, readBlock } from "./block-fields";
import { useSave } from "./use-save";

type Item = Pick<Place, "id" | "kind" | "name" | "label"> & { parent: string | null; isGate: boolean };
type Props = { community: string; slug: string; type: CommunityType; places: Item[] };
type Open = { what: "block" } | { what: "place"; parent: Item | null } | { what: "edit"; place: Item } | null;

export function PlacesEditor({ community, slug, type, places }: Props) {
  const [open, setOpen] = useState<Open>(null);
  const top = places.filter((place) => place.parent === null);
  const close = () => setOpen(null);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setOpen({ what: "place", parent: null })}><Plus aria-hidden="true" />{t("places.addArea")}</Button>
        <Button variant="outline" onClick={() => setOpen({ what: "block" })}><Plus aria-hidden="true" />{t("setup.addBlock")}</Button>
        <Button variant="outline" asChild><Link href={`/c/${slug}/settings/stickers`}><Printer aria-hidden="true" />{t("setup.stickers")}</Link></Button>
      </div>
      <PlaceList items={top} all={places} type={type} onOpen={setOpen} />
      <Dialog open={open !== null} onOpenChange={(next) => !next && close()}>
        <DialogContent aria-describedby={undefined}>
          {open?.what === "block" && <AddBlock community={community} type={type} onDone={close} />}
          {open?.what === "place" && <AddPlace community={community} parent={open.parent} type={type} onDone={close} />}
          {open?.what === "edit" && <EditPlace place={open.place} type={type} onDone={close} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

function PlaceList({ items, all, type, onOpen }: { items: Item[]; all: Item[]; type: CommunityType; onOpen: (open: Open) => void }) {
  return (
    <ul className="divide-y rounded-md border bg-card">
      {items.map((place, index) => <PlaceRow key={place.id} place={place} first={index === 0} last={index === items.length - 1} all={all} type={type} onOpen={onOpen} />)}
    </ul>
  );
}

function PlaceRow({ place, first, last, all, type, onOpen }: { place: Item; first: boolean; last: boolean; all: Item[]; type: CommunityType; onOpen: (open: Open) => void }) {
  const [shown, setShown] = useState(false);
  const { pending, problem, save } = useSave();
  const inside = all.filter((item) => item.parent === place.id);
  const holds = place.kind === "block" || place.kind === "floor";
  const units = place.kind === "unit";
  const Arrow = shown ? ChevronDown : ChevronRight;
  return (
    <li>
      <div className="flex min-h-14 items-center gap-1 px-2">
        {holds ? (
          <button type="button" aria-expanded={shown} onClick={() => setShown(!shown)} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-md px-2 text-left">
            <Arrow aria-hidden="true" className="size-4 shrink-0" />
            <span className="min-w-0 py-1">
              <span className="block font-semibold break-words">{place.name}</span>
              <span className="block text-sm text-muted-foreground">{t("places.inside", { n: inside.length })}</span>
            </span>
          </button>
        ) : (
          <span className="flex min-w-0 flex-1 items-center gap-2 px-2">
            <span className="truncate">{place.name}</span>
            {place.isGate && <span className="flex shrink-0 items-center gap-1 text-sm text-muted-foreground"><DoorOpen aria-hidden="true" className="size-4" />{t("places.gate")}</span>}
          </span>
        )}
        {!units && (
          <>
            <Button size="icon" variant="ghost" disabled={first || pending} aria-label={t("places.up", { name: place.label })} onClick={() => save(() => movePlace({ place: place.id, by: -1 }))}><ArrowUp aria-hidden="true" /></Button>
            <Button size="icon" variant="ghost" disabled={last || pending} aria-label={t("places.down", { name: place.label })} onClick={() => save(() => movePlace({ place: place.id, by: 1 }))}><ArrowDown aria-hidden="true" /></Button>
          </>
        )}
        <Button size="icon" variant="ghost" aria-label={t("places.edit", { name: place.label })} onClick={() => onOpen({ what: "edit", place })}><Pencil aria-hidden="true" /></Button>
      </div>
      <FormError>{problem}</FormError>
      {holds && shown && (
        <div className="grid gap-2 border-t py-3 pr-2 pl-4 sm:pl-8">
          <Button variant="ghost" className="justify-self-start" onClick={() => onOpen({ what: "place", parent: place })}>
            <Plus aria-hidden="true" />{t("places.addInside", { name: place.label })}
          </Button>
          {inside.length > 0 && <PlaceList items={inside} all={all} type={type} onOpen={onOpen} />}
        </div>
      )}
    </li>
  );
}

function AddBlock({ community, type, onDone }: { community: string; type: CommunityType; onDone: () => void }) {
  const [block, setBlock] = useState(emptyBlock);
  const [tried, setTried] = useState(false);
  const { pending, problem, save } = useSave();
  return (
    <>
      <DialogHeader><DialogTitle>{t("setup.addBlock")}</DialogTitle></DialogHeader>
      <form className="grid gap-4" noValidate onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        const read = readBlock(block);
        if (read.success) save(() => addBlock({ community, block: read.data }), onDone);
      }}>
        <BlockFields type={type} block={block} onChange={setBlock} showErrors={tried} />
        {problem && <FormError>{t("places.blockProblem")}</FormError>}
        <Button type="submit" disabled={pending}>{t(pending ? "form.sending" : "places.add")}</Button>
      </form>
    </>
  );
}

function AddPlace({ community, parent, type, onDone }: { community: string; parent: Item | null; type: CommunityType; onDone: () => void }) {
  const canUnit = parent !== null;
  const [kind, setKind] = useState<"common_area" | "asset" | "unit">(parent?.kind === "floor" ? "unit" : "common_area");
  const [name, setName] = useState("");
  const [gate, setGate] = useState(false);
  const [tried, setTried] = useState(false);
  const { pending, problem, save } = useSave();
  const mayBeGate = type === "gated_community" && kind === "common_area" && !parent;
  return (
    <>
      <DialogHeader><DialogTitle>{parent ? t("places.addInside", { name: parent.label }) : t("places.addArea")}</DialogTitle></DialogHeader>
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (name.trim()) save(() => addPlace({ community, parent: parent?.id ?? null, kind, name, isGate: mayBeGate && gate }), onDone);
      }}>
        <Choice legend={t("places.kind")} name="kind" value={kind} onChange={setKind} options={[
          { value: "common_area" as const, label: t("places.area"), hint: t("places.areaHint") },
          { value: "asset" as const, label: t("places.asset"), hint: t("places.assetHint") },
          ...(canUnit ? [{ value: "unit" as const, label: t(`words.${type}.Unit`) }] : []),
        ]} />
        <Field label={t("places.name")} error={tried && !name.trim() ? t("places.nameError") : undefined}>
          {(control) => <Input {...control} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}
        </Field>
        {mayBeGate && <Check label={t("places.isGate")} hint={t("places.isGateHint")} checked={gate} onChange={(event) => setGate(event.target.checked)} />}
        <FormError>{problem}</FormError>
        <Button type="submit" disabled={pending}>{t(pending ? "form.sending" : "places.add")}</Button>
      </form>
    </>
  );
}

function EditPlace({ place, type, onDone }: { place: Item; type: CommunityType; onDone: () => void }) {
  const [name, setName] = useState(place.name);
  const [gate, setGate] = useState(place.isGate);
  const [removing, setRemoving] = useState(false);
  const { pending, problem, setProblem, save } = useSave();
  if (removing) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("places.removeTitle", { name: place.label })}</DialogTitle>
          <DialogDescription className="text-base">{t(place.kind === "block" || place.kind === "floor" ? "places.removeAll" : "places.removeBody")}</DialogDescription>
        </DialogHeader>
        <FormError>{problem}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" disabled={pending} onClick={() => save(() => removePlace({ place: place.id }), onDone)}>{t("places.remove")}</Button>
          <Button variant="outline" onClick={() => { setProblem(undefined); setRemoving(false); }}>{t("reason.cancel")}</Button>
        </div>
      </>
    );
  }
  return (
    <>
      <DialogHeader><DialogTitle>{t("places.edit", { name: place.label })}</DialogTitle></DialogHeader>
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) save(() => changePlace({ place: place.id, name, isGate: gate }), onDone);
      }}>
        <Field label={t("places.name")} error={name.trim() ? undefined : t("places.nameError")}>
          {(control) => <Input {...control} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}
        </Field>
        {type === "gated_community" && place.kind === "common_area" && <Check label={t("places.isGate")} hint={t("places.isGateHint")} checked={gate} onChange={(event) => setGate(event.target.checked)} />}
        <FormError>{problem}</FormError>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={pending}>{t(pending ? "form.sending" : "form.save")}</Button>
          <Button variant="ghost" className="text-late hover:text-late" onClick={() => { setProblem(undefined); setRemoving(true); }} type="button">{t("places.remove")}</Button>
        </div>
      </form>
    </>
  );
}
