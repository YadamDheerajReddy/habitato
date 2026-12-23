"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { t } from "@/lib/i18n";
import type { Enums } from "@/lib/supabase/database.types";

export type ShownPhoto = { id: string; kind: Enums<"attachment_kind">; thumb: string; full: string; width: number; height: number };

/** Small pictures first. The full one loads only when tapped. */
export function PhotoGrid({ photos }: { photos: ShownPhoto[] }) {
  const router = useRouter();
  const [open, setOpen] = useState<string | null>(null);
  const [renewed, setRenewed] = useState(false);
  const shown = photos.find((photo) => photo.id === open);
  // The links end after ten minutes. A page left open asks for new ones, once.
  const renew = () => { if (!renewed) { setRenewed(true); router.refresh(); } };
  return (
    <>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((photo, index) => (
          <li key={photo.id}>
            <button type="button" onClick={() => setOpen(photo.id)} className="block w-full overflow-hidden rounded-md border">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link; the optimiser would cache it */}
              <img src={photo.thumb} alt={`${t(`photo.alt.${photo.kind}`)} (${index + 1})`} loading="lazy" onError={renew} className="aspect-square w-full bg-subtle object-cover" />
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={!!shown} onOpenChange={(next) => { if (!next) setOpen(null); }}>
        <DialogContent aria-describedby={undefined} className="sm:max-w-3xl">
          <DialogTitle>{t("issue.photo")}</DialogTitle>
          {shown && (
            // eslint-disable-next-line @next/next/no-img-element -- as above
            <img src={shown.full} alt={t(`photo.alt.${shown.kind}`)} width={shown.width} height={shown.height} onError={renew} className="mx-auto h-auto max-h-[75dvh] w-auto max-w-full rounded-md bg-subtle" />
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
