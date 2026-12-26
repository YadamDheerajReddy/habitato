"use client";

import { useOptimistic, useState, type DragEvent } from "react";
import Link from "next/link";
import { Ellipsis, Users } from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Field } from "@/components/form/field";
import { StatusChip } from "@/components/issue/status-chip";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useWork, type Guess } from "@/features/issues/components/use-work";
import type { WorkTools } from "@/features/issues/components/work-dialogs";
import type { WorkCard } from "@/features/issues/queries";
import { columnOf, COLUMNS, dropOn, isOpen, type Column, type WorkAction } from "@/features/issues/work";
import { t } from "@/lib/i18n";
import { deadlineState, deadlineText, durationText } from "@/lib/time/deadline";
import { useServerNow } from "@/lib/time/use-server-now";
import { useReady } from "@/lib/use-ready";

type Card = WorkCard & { place: string };
type Props = { slug: string; community: string; cards: Card[]; now: string; tools: WorkTools; late: number; told: string | null; more: number | null };

export function Board({ slug, community, cards, now: loadedAt, tools, late, told, more }: Props) {
  const now = useServerNow(loadedAt).toISOString();
  // A guess only lasts until the server answers. Then the real card takes its place, moved or not.
  const [shown, guess] = useOptimistic(cards, (all, next: Guess) => all.map((card) => (card.id === next.id ? { ...card, ...next, actions: [] } : card)));
  const { run, dialog } = useWork({ tools, guess });
  const [words, setWords] = useState("");
  const [column, setColumn] = useState<Column>("new");
  const [dragged, setDragged] = useState<string | null>(null);
  const [over, setOver] = useState<Column | null>(null);
  const wanted = words.trim().toLowerCase();
  const found = shown.filter((card) => !wanted || `${card.code} ${card.title} ${card.place} ${card.assigneeName ?? ""} ${card.categoryName}`.toLowerCase().includes(wanted));
  const inColumn = Object.groupBy(found, (card) => columnOf(card.status) ?? "none");
  const open = shown.filter((card) => isOpen(card.status)).length;
  const first = late > 0 ? cards.find((card) => isLate(card, now)) : undefined;

  const drop = (event: DragEvent, to: Column) => {
    event.preventDefault();
    setOver(null);
    const card = shown.find((item) => item.id === dragged);
    setDragged(null);
    const result = card && dropOn(to, card);
    if (!card || !result) return;
    if ("refused" in result) toast.info(t(`board.refused.${result.refused}`));
    else run(result.action, card, document.getElementById(`card-${card.id}`));
  };

  return (
    <div className="grid gap-6">
      <div className="grid gap-1">
        <h1 className="type-title">{t("board.title")}</h1>
        <p className="text-muted-foreground">{community}: {t("board.summary", { open: more ?? open, late })}</p>
      </div>
      {first && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-late-bg px-4 py-3 text-status-late">
          <p><strong>{t("board.overdue", { code: first.code })}</strong> {told} {late === 2 ? t("board.oneMoreLate") : late > 2 ? t("board.alsoLate", { n: late - 1 }) : null}</p>
          <Button asChild variant="outline" className="text-foreground"><Link href={`/c/${slug}/issues/${first.number}`}>{t("board.open")}</Link></Button>
        </div>
      )}
      {cards.length === 0 ? <Message title={t("board.none", { place: community })} body={t("board.noneBody")} className="mx-0" /> : (
        <>
          <Field label={t("board.search")} className="max-w-md">
            {(control) => <Input {...control} type="search" value={words} maxLength={60} onChange={(event) => setWords(event.target.value)} />}
          </Field>
          {more && <p className="text-sm text-muted-foreground">{t("board.limit", { n: cards.length, total: more })}</p>}
          <p className="hidden text-sm text-muted-foreground lg:block">{t("board.hint")}</p>
          <div role="group" aria-label={t("board.title")} className="grid grid-cols-2 gap-2 md:hidden">
            {COLUMNS.map((item) => (
              <Button key={item} variant={item === column ? "default" : "outline"} aria-pressed={item === column} onClick={() => setColumn(item)}>
                {t(`board.columns.${item}`)} <span className="tabular-nums">{inColumn[item]?.length ?? 0}</span>
              </Button>
            ))}
          </div>
          <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-4">
            {COLUMNS.map((item) => (
              <section key={item} aria-labelledby={`column-${item}`} data-column={item}
                onDragOver={(event) => { if (dragged) { event.preventDefault(); setOver(item); } }} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(null); }} onDrop={(event) => drop(event, item)}
                className={cn("min-w-0 content-start gap-3 rounded-lg bg-subtle p-3 md:grid", item === column ? "grid" : "hidden", over === item && "outline-2 outline-ring")}>
                <h2 id={`column-${item}`} className="font-semibold">{t(`board.columns.${item}`)} <span className="text-muted-foreground tabular-nums">{inColumn[item]?.length ?? 0}</span></h2>
                {inColumn[item] ? (
                  <ul className="grid gap-3">
                    {inColumn[item].map((card) => (
                      <BoardCard key={card.id} card={card} slug={slug} now={now} dragged={dragged === card.id} onAction={(action, from) => run(action, card, from)}
                        onDragStart={(event) => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", card.code); setDragged(card.id); }}
                        onDragEnd={() => { setDragged(null); setOver(null); }} />
                    ))}
                  </ul>
                ) : <p className="py-4 text-sm text-muted-foreground">{wanted ? t("board.noMatch") : t(`board.empty.${item}`)}</p>}
              </section>
            ))}
          </div>
        </>
      )}
      {dialog}
    </div>
  );
}

const isLate = (card: Card, now: string) => isOpen(card.status) && card.status !== "on_hold" && new Date(card.dueAt) <= new Date(now);

type CardProps = { card: Card; slug: string; now: string; dragged: boolean; onAction: (action: WorkAction, from: HTMLElement | null) => void; onDragStart: (event: DragEvent) => void; onDragEnd: () => void };

function BoardCard({ card, slug, now, dragged, onAction, onDragStart, onDragEnd }: CardProps) {
  const ready = useReady();
  const at = new Date(now);
  const late = isLate(card, now);
  const reply = card.replyBy && card.status !== "resolved" && new Date(card.replyBy) > at ? Math.floor((new Date(card.replyBy).getTime() - at.getTime()) / 60_000) : null;
  const due = card.status === "resolved" ? t("board.waiting")
    : late || reply === null ? deadlineText(deadlineState({ startedAt: new Date(card.startedAt), dueAt: new Date(card.dueAt), now: at, heldSince: card.heldSince ? new Date(card.heldSince) : null }), t)
      : t("board.replyIn", { time: durationText(reply, t) });
  const movable = ready && card.actions.length > 0;
  return (
    <li draggable={movable} onDragStart={onDragStart} onDragEnd={onDragEnd} className={cn("grid gap-2 rounded-md border bg-card p-3", movable && "lg:cursor-grab", dragged && "opacity-50")}>
      <div className="flex items-start justify-between gap-2">
        <Link href={`/c/${slug}/issues/${card.number}`} draggable={false} className="min-w-0 flex-1 rounded-sm hover:underline">
          <span className="type-code block text-muted-foreground">{card.code}</span>
          <span className="block font-semibold break-words">{card.title}</span>
        </Link>
        {card.actions.length > 0 && (
          <DropdownMenu modal={false}>
            <DropdownMenuTrigger asChild>
              <Button id={`card-${card.id}`} variant="ghost" size="icon" className="-mt-1 -mr-1" disabled={!ready} aria-label={t("board.more", { code: card.code })}><Ellipsis aria-hidden="true" /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {card.actions.map((action) => (
                <DropdownMenuItem key={action} onSelect={() => onAction(action, document.getElementById(`card-${card.id}`))}>{t(`work.actions.${action}`)}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <p className="flex flex-wrap gap-x-3 text-sm text-muted-foreground">
        <span>{card.place}</span>
        {card.supporters > 0 && <span className="flex items-center gap-1"><Users aria-hidden="true" className="size-4" />{t(card.supporters === 1 ? "issues.oneMore" : "issues.more", { n: card.supporters })}</span>}
      </p>
      {(card.status === "on_hold" || card.status === "reopened" || card.status === "acknowledged") && <StatusChip status={card.status} className="justify-self-start" />}
      <p className="flex flex-wrap justify-between gap-x-3 text-sm">
        <span className="break-words">{card.assigneeName ?? t("board.nobody")}</span>
        <span className={cn("font-semibold", late && "text-late")}>{due}</span>
      </p>
    </li>
  );
}
