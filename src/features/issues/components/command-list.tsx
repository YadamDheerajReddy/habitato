"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { NAV_PATHS, sideMenu, type Viewer } from "@/components/shell/navigation";
import { Command, CommandDialog, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList as Results } from "@/components/ui/command";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { findAnything } from "../actions";

type Found = Extract<Awaited<ReturnType<typeof findAnything>>, { ok: true }>["data"];
const nothing: Found = { issues: [], people: [], places: [] };
const PAUSE_MS = 250;

type Props = { open: boolean; onOpenChange: (open: boolean) => void; community: string; slug: string; viewer: Viewer };

export default function CommandList({ open, onOpenChange, community, slug, viewer }: Props) {
  const router = useRouter();
  const [words, setWords] = useState("");
  const [answer, setAnswer] = useState<{ to: string; found: Found; problem?: string }>({ to: "", found: nothing });
  const asked = words.trim();
  useEffect(() => {
    if (asked.length < 2) return;
    let old = false;
    const timer = setTimeout(async () => {
      const result = await findAnything({ community, words: asked }).catch(() => null);
      if (old) return;
      setAnswer(result?.ok ? { to: asked, found: result.data } : { to: asked, found: nothing, problem: result ? failureText(result) : t("find.failed") });
    }, PAUSE_MS);
    return () => { old = true; clearTimeout(timer); };
  }, [asked, community]);

  const found = asked.length < 2 ? nothing : answer.found;
  const waiting = asked.length >= 2 && answer.to !== asked;
  const pages = (["report", ...sideMenu(viewer), "inbox"] as (keyof typeof NAV_PATHS)[])
    .map((key) => ({ key, name: key === "report" ? t("report.title") : t(`nav.${key}`), href: `/c/${slug}${NAV_PATHS[key]}` }))
    .filter((page) => page.name.toLowerCase().includes(asked.toLowerCase()));
  const go = (href: string) => {
    onOpenChange(false);
    setWords("");
    router.push(href);
  };
  return (
    <CommandDialog open={open} onOpenChange={onOpenChange} title={t("find.title")} description={t("find.body")}>
      <Command shouldFilter={false} label={t("find.title")}>
        <CommandInput value={words} onValueChange={setWords} placeholder={t("find.placeholder")} maxLength={60} />
        <Results>
          <CommandEmpty>{waiting ? t("find.searching") : (answer.problem ?? t("find.none"))}</CommandEmpty>
          {found.issues.length > 0 && (
            <CommandGroup heading={t("find.issues")}>
              {found.issues.map((issue) => <CommandItem key={issue.number} value={`issue ${issue.number}`} onSelect={() => go(`/c/${slug}/issues/${issue.number}`)}><span className="type-code shrink-0 text-muted-foreground">{issue.code}</span><span className="min-w-0 break-words">{issue.title}</span></CommandItem>)}
            </CommandGroup>
          )}
          {found.people.length > 0 && (
            <CommandGroup heading={t("find.people")}>
              {found.people.map((person) => <CommandItem key={person.member} value={`person ${person.member}`} onSelect={() => go(`/c/${slug}/settings/people?member=${person.member}`)}>{person.name}</CommandItem>)}
            </CommandGroup>
          )}
          {found.places.length > 0 && (
            <CommandGroup heading={t("find.places")}>
              {found.places.map((place) => <CommandItem key={place.id} value={`place ${place.id}`} onSelect={() => go(`/c/${slug}/issues?block=${place.id}`)}>{place.name}</CommandItem>)}
            </CommandGroup>
          )}
          {pages.length > 0 && (
            <CommandGroup heading={t("find.pages")}>
              {pages.map((page) => <CommandItem key={page.key} value={`page ${page.key}`} onSelect={() => go(page.href)}>{page.name}</CommandItem>)}
            </CommandGroup>
          )}
        </Results>
      </Command>
    </CommandDialog>
  );
}
