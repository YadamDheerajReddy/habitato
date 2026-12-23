"use client";

import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { Lock, Phone } from "lucide-react";
import { Check, Choice, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { CategoryIcon } from "@/features/community/icons";
import { PRIORITIES, type Priority } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { reportIssue } from "../actions";
import { dropDraft, loadDraft, newDraft, saveDraft, type Draft } from "../draft";
import { suggestCategory, suggestPriority } from "../suggest";
import { TEXT_MAX, TEXT_MIN } from "../text";
import type { Contact, ReportCategory, ReportPlace } from "../types";
import { Chips } from "./chips";
import { PhotoField } from "./photo-field";
import { PlacePicker } from "./place-picker";
import { ReportSent, type Sent } from "./report-sent";
import { usePhotos } from "./use-photos";

type Props = {
  community: string; member: string; slug: string; places: ReportPlace[]; categories: ReportCategory[]; contacts: Contact[];
  /** The person's own flat or room. */
  home: string | null;
  /** From a QR sticker. */
  scanned: string | null;
};

const noChange = () => () => {};

/** The draft lives on the phone, so the form can only be drawn there. */
export function ReportForm(props: Props) {
  const onPhone = useSyncExternalStore(noChange, () => true, () => false);
  const [round, setRound] = useState(0);
  if (!onPhone) return <div role="status" className="grid max-w-xl gap-4"><span className="sr-only">{t("states.loading")}</span><Skeleton className="h-24" /><Skeleton className="h-11" /><Skeleton className="h-11" /></div>;
  return <Form key={round} {...props} scanned={round ? null : props.scanned} onAgain={() => setRound(round + 1)} />;
}

type Problems = { text?: string; place?: string; category?: string; form?: string };

function Form({ community, member, slug, places, categories, contacts, home, scanned, onAgain }: Props & { onAgain: () => void }) {
  const [kept] = useState(() => loadDraft(member));
  const [draft, setDraft] = useState<Draft>(() => {
    const start = kept ?? newDraft();
    // Places and categories can be removed while a draft waits.
    const place = scanned ?? (places.some((item) => item.id === start.place) ? start.place : "");
    return { ...start, place, visibility: place === start.place ? start.visibility : null, category: categories.some((item) => item.id === start.category) ? start.category : null };
  });
  const [settled, setSettled] = useState(draft.text);
  const [problems, setProblems] = useState<Problems>({});
  const [sent, setSent] = useState<Sent | null>(null);
  const [pending, start] = useTransition();
  const photos = usePhotos();
  const form = useRef<HTMLFormElement>(null);

  // Suggestions wait until the person pauses.
  useEffect(() => {
    const timer = setTimeout(() => setSettled(draft.text), 800);
    return () => clearTimeout(timer);
  }, [draft.text]);

  const place = places.find((item) => item.id === draft.place);
  const guess = (text: string) => suggestCategory(text, place?.label ?? "", categories.filter((item) => !item.is_sensitive));
  const chosen = categories.find((item) => item.id === draft.category) ?? null;
  const category = chosen ?? guess(settled);
  const conduct = category?.is_sensitive ?? false;
  const priorityFor = (kind: ReportCategory | null, text: string): Priority => {
    const usual = kind?.default_priority ?? "medium";
    // Critical belongs to the category. Anyone else can go as far as High.
    if (draft.priority) return draft.priority === "critical" && usual !== "critical" ? "high" : draft.priority;
    return suggestPriority(text, usual);
  };
  const priority = priorityFor(category, settled);
  const visibility = draft.visibility ?? (place?.kind === "unit" ? "private" : "community");

  // A private matter must leave nothing on a phone that others may pick up.
  useEffect(() => {
    if (sent || conduct || !draft.text.trim()) dropDraft(member);
    else saveDraft(member, draft);
  }, [draft, conduct, member, sent]);

  const set = (change: Partial<Draft>) => setDraft((old) => ({ ...old, ...change }));

  const submit = () => {
    const kind = category ?? guess(draft.text);
    if (kind?.is_sensitive) return;
    const found: Problems = {
      text: draft.text.trim().length < TEXT_MIN ? t("report.textError") : undefined,
      place: place ? undefined : t("report.whereError"),
      category: kind ? undefined : t("form.chooseOne"),
    };
    setProblems(found);
    if (!place || !kind || found.text) {
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>("[aria-invalid=true], fieldset:has([role=alert]) input")?.focus());
      return;
    }
    if (photos.photos.some((photo) => photo.state === "preparing")) return setProblems({ form: t("photo.wait") });
    start(async () => {
      try {
        const result = await reportIssue({
          community, clientId: draft.clientId, text: draft.text, place: place.id, category: kind.id, priority: priorityFor(kind, draft.text), visibility, anonymous: draft.anonymous,
        });
        if (!result.ok) return setProblems({ form: failureText(result) });
        dropDraft(member);
        setSent(result.data);
        window.scrollTo(0, 0);
        void photos.send(result.data.id);
      } catch {
        // No answer came back. It may have arrived all the same; sending the same draft again is safe.
        setProblems({ form: t("report.noSignal") });
      }
    });
  };

  if (sent) return <ReportSent sent={sent} slug={slug} photos={photos.photos} onRetry={(photo) => photos.sendOne(sent.id, photo)} onAgain={onAgain} />;

  const atHome = draft.anonymous && place?.id === home;
  const priorities = PRIORITIES.filter((item) => item !== "critical" || category?.default_priority === "critical");
  return (
    <form ref={form} noValidate className="grid max-w-xl gap-7" onSubmit={(event) => { event.preventDefault(); submit(); }}>
      <h1 className="type-title">{t("report.title")}</h1>
      {kept?.text && (
        <p className="flex flex-wrap items-center justify-between gap-x-4 rounded-md bg-status-neutral-bg px-3 py-1 text-status-neutral">
          {t("report.draft")}
          <Button type="button" variant="link" className="px-0" onClick={() => { dropDraft(member); onAgain(); }}>{t("report.startAgain")}</Button>
        </p>
      )}
      <Field label={t("report.what")} hint={conduct ? undefined : t("report.whatHint")} error={problems.text}>
        {(control) => <Textarea {...control} rows={4} value={draft.text} maxLength={TEXT_MAX} onChange={(event) => { set({ text: event.target.value }); setProblems((old) => ({ ...old, text: undefined })); }} />}
      </Field>
      <PlacePicker places={places} home={home} value={draft.place} error={problems.place} onChange={(id) => { set({ place: id, visibility: null }); setProblems((old) => ({ ...old, place: undefined })); }} />
      {!conduct && <PhotoField photos={photos.photos} onAdd={photos.add} onRemove={photos.remove} />}
      <Chips legend={t("report.category")} name="category" value={category?.id ?? null} error={category ? undefined : problems.category}
        note={!chosen && category ? t("report.suggested") : undefined}
        options={categories.map((item) => ({ value: item.id, label: item.name, icon: <CategoryIcon name={item.icon} className="size-4 shrink-0" /> }))}
        onChange={(id) => set({ category: id })} />
      {conduct ? <SafeDeskClosed contacts={contacts} /> : (
        <>
          {category && (
            <Chips legend={t("report.priority")} name="priority" value={priority} note={draft.priority ? undefined : t("report.suggested")}
              options={priorities.map((item) => ({ value: item, label: t(`priority.${item}`) }))} onChange={(value) => set({ priority: value })} />
          )}
          <Choice legend={t("report.visibility")} name="visibility" value={visibility} onChange={(value) => set({ visibility: value })}
            options={[
              { value: "community", label: t("report.community"), hint: t("report.communityHint") },
              { value: "private", label: t("report.private"), hint: t("report.privateHint") },
            ]} />
          <div>
            <Check label={t("report.hide")} hint={t(visibility === "community" ? "report.hideHint" : "report.hideHintPrivate")} checked={draft.anonymous} onChange={(event) => set({ anonymous: event.target.checked })} />
            {atHome && <p role="status" className="text-sm text-muted-foreground">{t("report.hideHome")}</p>}
          </div>
          <FormError>{problems.form}</FormError>
          <Button type="submit" size="lg" className="w-full sm:w-auto sm:justify-self-start" disabled={pending}>{t(pending ? "form.sending" : "report.title")}</Button>
        </>
      )}
    </form>
  );
}

/** The Safe Desk opens in Phase 8. Until then this form must not carry anything like it. */
function SafeDeskClosed({ contacts }: { contacts: Contact[] }) {
  return (
    <section className="grid gap-4 rounded-md border bg-card p-4" aria-labelledby="closed">
      <h2 id="closed" className="type-section flex items-center gap-2"><Lock aria-hidden="true" className="size-5 shrink-0" />{t("report.closedTitle")}</h2>
      <p>{t("report.closedBody")}</p>
      {contacts.length > 0 && (
        <ul className="grid gap-2">
          {contacts.map((contact, index) => (
            <li key={index} className="flex flex-wrap items-center justify-between gap-x-4">
              <span className="font-semibold">{contact.name}</span>
              {contact.phone && <a href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} className="inline-flex min-h-11 items-center gap-2 font-semibold text-ring underline underline-offset-4"><Phone aria-hidden="true" className="size-4" />{contact.phone}</a>}
            </li>
          ))}
        </ul>
      )}
      <p><a href="tel:112" className="inline-flex min-h-11 items-center font-semibold text-late underline underline-offset-4">{t("report.danger")}</a></p>
    </section>
  );
}
