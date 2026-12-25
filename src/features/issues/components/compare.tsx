"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

type Picture = { full: string; width: number; height: number };

/** Before and after in one frame. Drag across it, use the arrow keys, or press a button. */
export function Compare({ before, after }: { before: Picture; after: Picture }) {
  const router = useRouter();
  const [at, setAt] = useState(50);
  const [renewed, setRenewed] = useState(false);
  // The links last ten minutes. A page left open asks for new ones, once.
  const renew = () => { if (!renewed) { setRenewed(true); router.refresh(); } };
  const label = "pointer-events-none absolute top-2 rounded-full bg-card px-2.5 py-1 text-sm font-semibold text-foreground";
  return (
    <div className="grid gap-3">
      <div className="relative w-full overflow-hidden rounded-md bg-subtle has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring" style={{ aspectRatio: `${after.width} / ${after.height}`, maxHeight: "70dvh" }}>
        {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link; the optimiser would cache it */}
        <img src={before.full} alt={t("photo.alt.before")} onError={renew} className="absolute inset-0 size-full object-contain" />
        <div className="absolute inset-0 bg-subtle" style={{ clipPath: `inset(0 0 0 ${at}%)` }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
          <img src={after.full} alt={t("photo.alt.after")} onError={renew} className="size-full object-contain" />
        </div>
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-1 -translate-x-1/2 bg-card" style={{ left: `${at}%` }} />
        {at > 25 && <span aria-hidden="true" className={`${label} left-2`}>{t("photo.before")}</span>}
        {at < 75 && <span aria-hidden="true" className={`${label} right-2`}>{t("photo.afterWord")}</span>}
        <input type="range" min={0} max={100} value={at} onChange={(event) => setAt(Number(event.target.value))} aria-label={t("photo.compare")} className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0" />
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={() => setAt(100)}>{t("photo.showBefore")}</Button>
        <Button variant="outline" onClick={() => setAt(0)}>{t("photo.showAfter")}</Button>
      </div>
    </div>
  );
}
