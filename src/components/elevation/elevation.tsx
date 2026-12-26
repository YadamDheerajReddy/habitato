"use client";

import { useEffect, useState } from "react";
import { Building2, List } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { Building, windowAt } from "./building";
import { lightUp, relight, windowOrder, type Glow, type Lights } from "./windows";

export type LitBlock = {
  id: string; name: string; floors: number; columns: number;
  open: number; overdue: number; /** Marked as fixed, until the reporter agrees. */ waiting: number; /** Agreed in the last 7 days. */ fixed: number; health: number;
};
export type ElevationView = "picture" | "list";

const facts = (block: LitBlock) => [
  ...(block.open ? [t("elevation.open", { n: block.open })] : block.waiting ? [] : [t("elevation.noneOpen")]),
  ...(block.overdue ? [t("elevation.overdue", { n: block.overdue })] : []),
  ...(block.waiting ? [t("elevation.waiting", { n: block.waiting })] : []),
];

/** Read out as "Cedar, 4 open, 1 overdue, health 72". */
const label = (block: LitBlock) => [block.name, ...facts(block), t("elevation.health", { n: block.health })].join(", ");

/** Every block leaves room for the same number of lines, so all of them stand on one ground. */
const ROOM = ["min-h-[1lh]", "min-h-[2lh]", "min-h-[3lh]"];

type Shown = { order: number[]; lights: Lights; fresh: number[]; gone: { window: number; glow: Glow }[]; confirmed: boolean };
const firstLook = (block: LitBlock): Shown => {
  const order = windowOrder(block.id, block.floors * block.columns);
  return { order, lights: lightUp(order, block.open + block.waiting, block.overdue), fresh: [], gone: [], confirmed: false };
};

/** Lit windows only. Each keeps its place, so a change moves one window and nothing else. */
function Windows({ block, shown, wake, from }: { block: LitBlock; shown: Shown; wake: number; from: number }) {
  const lit = [...shown.lights].toSorted(([a], [b]) => a - b);
  return (
    <>
      {lit.map(([place, glow], at) => (
        <rect key={place} data-window={glow} {...windowAt(place, block.columns)} width="6" height="7" rx="1"
          className={cn("window", glow === "late" ? "window-late" : "fill-lit", shown.fresh.includes(place) && "window-new", wake > 0 && "window-wake")}
          style={wake > 0 ? { animationDelay: `${Math.round(((from + at) / wake) * 600)}ms` } : undefined} />
      ))}
      {shown.gone.map(({ window: place, glow }) => {
        const { x, y } = windowAt(place, block.columns);
        return (
          <g key={`gone-${place}`}>
            <rect x={x} y={y} width="6" height="7" rx="1" className={cn("window-gone", glow === "late" ? "fill-late" : "fill-lit")} />
            {shown.confirmed && <path d={`M${x - 0.5} ${y + 3.5}l2.5 2.5 4.5-5`} className="window-tick fill-none stroke-lit" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />}
          </g>
        );
      })}
    </>
  );
}

/**
 * The Living Elevation (document 03, section 6). Amber is open, red is overdue, dark is calm.
 * `wake` is set on the first visit of the day: the server decides, so nothing flashes first.
 */
export function Elevation({ blocks, picked, onPick, view, onView, wake = false, headline }: {
  blocks: LitBlock[]; picked: string | null; onPick: (id: string | null) => void;
  view: ElevationView; onView: (view: ElevationView) => void; wake?: boolean; headline: string[];
}) {
  const [now, setNow] = useState(() => ({ blocks, shown: new Map(blocks.map((block) => [block.id, firstLook(block)])), changed: false }));
  if (now.blocks !== blocks) {
    // New numbers arrived while someone was watching. Change only the windows that changed.
    const changedAny = JSON.stringify(now.blocks) !== JSON.stringify(blocks);
    setNow({
      blocks, changed: now.changed || changedAny,
      shown: !changedAny ? now.shown : new Map(blocks.map((block) => {
        const before = now.blocks.find((item) => item.id === block.id);
        const was = now.shown.get(block.id);
        if (!before || !was || was.order.length !== block.floors * block.columns) return [block.id, firstLook(block)];
        if (JSON.stringify(before) === JSON.stringify(block)) return [block.id, was];
        return [block.id, { order: was.order, ...relight(was.lights, was.order, block.open + block.waiting, block.overdue), confirmed: block.fixed > before.fixed }];
      })),
    });
  }
  // Kept from the first look: the next answer from the server already says "seen today".
  const [first] = useState(wake);
  const tallest = Math.max(1, ...blocks.map((block) => block.floors));
  const lines = Math.max(1, ...blocks.map((block) => facts(block).length));
  const litBefore = blocks.map((_, at) => blocks.slice(0, at).reduce((sum, block) => sum + (now.shown.get(block.id)?.lights.size ?? 0), 0));
  const total = blocks.reduce((sum, block) => sum + (now.shown.get(block.id)?.lights.size ?? 0), 0);
  const waking = first && !now.changed ? Math.max(1, total) : 0;

  return (
    <section aria-labelledby="elevation" className="grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div role="status" className="grid gap-1">
          <h2 id="elevation" className="type-section text-2xl">{headline[0]}</h2>
          {headline.slice(1).map((line) => <p key={line}>{line}</p>)}
        </div>
        <div role="group" aria-label={t("elevation.view")} className="flex gap-2">
          {([["picture", Building2], ["list", List]] as const).map(([option, Icon]) => (
            <Button key={option} variant="outline" aria-pressed={view === option} onClick={() => onView(option)} className="aria-pressed:border-primary aria-pressed:bg-subtle">
              <Icon aria-hidden="true" />{t(`elevation.${option}`)}
            </Button>
          ))}
        </div>
      </div>
      {view === "picture" ? (
        <>
          <ul className="flex flex-wrap items-end gap-x-2 gap-y-4 rounded-md border bg-card px-2 pt-6 pb-2 sm:gap-x-4 sm:px-4 lg:gap-x-8">
            {blocks.map((block, at) => {
              const shown = now.shown.get(block.id) ?? firstLook(block);
              const on = picked === block.id;
              return (
                <li key={block.id}>
                  <button type="button" aria-pressed={on} onClick={() => onPick(on ? null : block.id)}
                    className="group relative grid min-h-11 min-w-20 cursor-pointer content-end rounded-md px-1 pt-2 text-center hover:bg-subtle aria-pressed:bg-subtle">
                    <Building floors={block.floors} columns={block.columns} tallest={tallest}
                      className={cn("mx-auto block transition-transform duration-200 group-aria-pressed:-translate-y-2", picked && !on && "opacity-50")}>
                      <Windows block={block} shown={shown} wake={waking} from={litBefore[at]} />
                    </Building>
                    <span className="sr-only">{label(block)}</span>
                    <span aria-hidden="true" className="block border-t-2 border-control pt-2 text-sm font-semibold break-words">{block.name}</span>
                    <span aria-hidden="true" className={cn("mb-2 block text-xs text-muted-foreground", ROOM[lines - 1])}>
                      {facts(block).map((fact, line) => <span key={fact} className={cn("block", line === 1 && block.overdue > 0 && "font-semibold text-late")}>{fact}</span>)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-2"><Key glow="open" />{t("elevation.keyOpen")}</span>
            <span className="flex items-center gap-2"><Key glow="late" />{t("elevation.keyLate")}</span>
            <span>{t("elevation.howMany")}</span>
          </p>
        </>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t("elevation.table")}</caption>
            <thead className="border-b text-muted-foreground">
              <tr>{(["place", "openHead", "overdueHead", "waitingHead", "healthHead"] as const).map((head) => <th key={head} scope="col" className="px-1.5 py-2 align-bottom font-semibold first:pl-4 last:pr-3 sm:px-3">{t(`elevation.${head}`)}</th>)}</tr>
            </thead>
            <tbody className="divide-y tabular-nums">
              {blocks.map((block) => (
                <tr key={block.id} className={cn(picked === block.id && "bg-subtle")}>
                  <th scope="row" className="pl-1">
                    <button type="button" aria-pressed={picked === block.id} onClick={() => onPick(picked === block.id ? null : block.id)}
                      className="min-h-11 cursor-pointer px-3 text-left font-semibold text-ring underline underline-offset-4">{block.name}</button>
                  </th>
                  <td className="px-1.5 sm:px-3">{block.open}</td>
                  <td className={cn("px-1.5 sm:px-3", block.overdue > 0 && "font-semibold text-late")}>{block.overdue}</td>
                  <td className="px-1.5 sm:px-3">{block.waiting}</td>
                  <td className="px-1.5 sm:px-3">{block.health}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

const Key = ({ glow }: { glow: Glow }) => (
  <svg width="16" height="16" viewBox="0 0 12 12" aria-hidden="true" className="shrink-0">
    <rect width="12" height="12" rx="1" className="fill-peacock" />
    <rect x="3" y="2.5" width="6" height="7" rx="1" className={glow === "late" ? "window-late" : "fill-lit"} />
  </svg>
);

/** Remembers one small choice for this community, where the server can read it before drawing. */
export function useRemember(name: string, value: string, days: number) {
  useEffect(() => { document.cookie = `${name}=${value}; path=/; max-age=${days * 86_400}; samesite=lax`; }, [name, value, days]);
}
