"use client";

import { useState } from "react";
import { Elevation, type ElevationView, type LitBlock } from "@/components/elevation/elevation";
import { Button } from "@/components/ui/button";
import { fingerprint, type LedgerEntry } from "@/features/ledger/chain";
import { Verify } from "@/features/ledger/components/verify";
import { t } from "@/lib/i18n";

const quiet = { open: 0, overdue: 0, waiting: 0, fixed: 0, health: 100 };
const start: LitBlock[] = [
  { ...quiet, id: "a", name: "Aster", floors: 7, columns: 4, open: 4, health: 84 },
  { ...quiet, id: "b", name: "Banyan", floors: 5, columns: 6 },
  { ...quiet, id: "c", name: "Cedar", floors: 8, columns: 4, open: 4, overdue: 1, waiting: 1, health: 72 },
  { ...quiet, id: "d", name: t("elevation.shared"), floors: 2, columns: 6, open: 1, health: 96 },
];

export function ElevationDemo({ wake }: { wake: boolean }) {
  const [blocks, setBlocks] = useState(start);
  const [picked, pick] = useState<string | null>(null);
  const [view, setView] = useState<ElevationView>("picture");
  const change = (by: Partial<LitBlock>) => setBlocks(blocks.map((block) => (block.id !== "c" ? block : {
    ...block, open: block.open + (by.open ?? 0), overdue: block.overdue + (by.overdue ?? 0), waiting: block.waiting + (by.waiting ?? 0), fixed: block.fixed + (by.fixed ?? 0),
  })));
  const cedar = blocks[2];
  return (
    <div className="grid gap-4">
      <Elevation blocks={blocks} picked={picked} onPick={pick} view={view} onView={setView} wake={wake}
        headline={[t("elevation.lit", { n: blocks.reduce((sum, block) => sum + block.open + block.waiting, 0) }), t(cedar.overdue === 1 ? "elevation.oneLate" : "elevation.late", { n: cedar.overdue })]} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={() => change({ open: 1 })}>{t("styleguide.elevationNew")}</Button>
        <Button variant="outline" disabled={cedar.overdue >= cedar.open} onClick={() => change({ overdue: 1 })}>{t("styleguide.elevationLate")}</Button>
        <Button variant="outline" disabled={cedar.open <= cedar.overdue} onClick={() => change({ open: -1, fixed: 1 })}>{t("styleguide.elevationFixed")}</Button>
      </div>
    </div>
  );
}

const lines = { 1: t("history.created"), 2: t("history.status.on_hold"), 3: t("history.status.resolved"), 4: t("history.status.closed") };

async function sample(): Promise<LedgerEntry[]> {
  const entries: LedgerEntry[] = [];
  for (const [at, note] of ["", "Waiting for a part \\| 🔧 लिफ्ट बंद है లిఫ్ట్", "Replaced the motor", ""].entries()) {
    const payload = [entries.at(-1)?.hash ?? "genesis", "SKY-0142", at + 1, at ? "status_changed" : "created", "", "", "", at === 0 || at === 3 ? "reporter" : "staff", note, "", 1766500000000000 + at * 3_600_000_000].join("|");
    entries.push({ seq: at + 1, payload, hash: await fingerprint(payload) });
  }
  return entries;
}

export function LedgerDemo() {
  const [damaged, setDamaged] = useState(false);
  return (
    <div className="grid max-w-3xl gap-4">
      <Button variant="outline" className="justify-self-start" onClick={() => setDamaged(!damaged)}>{t(damaged ? "styleguide.ledgerWhole" : "styleguide.ledgerBreak")}</Button>
      <Verify key={String(damaged)} code="SKY-0142" lines={lines} load={async () => {
        const entries = await sample();
        return { ok: true, data: { entries: damaged ? entries.with(2, { ...entries[2], payload: entries[2].payload.replace("motor", "door") }) : entries, intact: !damaged, firstBroken: damaged ? 3 : null } };
      }}>
        <h3 className="font-semibold">{t("issue.history")}</h3>
      </Verify>
    </div>
  );
}
