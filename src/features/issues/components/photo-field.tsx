"use client";

import { useEffect, useRef } from "react";
import { Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";
import { MAX_PHOTOS, type PickedPhoto } from "./use-photos";

type Props = {
  photos: PickedPhoto[]; onAdd: (files: File[]) => void; onRemove: (id: string) => void; max?: number; label?: string;
  /** Goes straight to the camera on a phone, as soon as this appears. A computer opens a file window instead. */
  camera?: boolean;
};

export function PhotoField({ photos, onAdd, onRemove, max = MAX_PHOTOS, label = t("photo.add"), camera = false }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  // The tap that opened this still counts for a moment. Without one, browsers refuse to open the camera.
  useEffect(() => { if (camera && navigator.userActivation?.isActive) picker.current?.click(); }, [camera]);
  return (
    <div className="grid justify-items-start gap-3">
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative size-24 overflow-hidden rounded-md border bg-subtle">
              {photo.preview ? (
                // eslint-disable-next-line @next/next/no-img-element -- a picture still on this phone
                <img src={photo.preview} alt={t("photo.number", { n: index + 1 })} className="size-full object-cover" />
              ) : photo.state === "unreadable" ? (
                <p role="alert" className="p-2 text-xs text-late">{t("photo.unreadable")}</p>
              ) : <Skeleton className="size-full" />}
              <Button type="button" variant="outline" size="icon" className="absolute top-0 right-0" aria-label={t("photo.remove", { n: index + 1 })} onClick={() => onRemove(photo.id)}><X aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}
      {photos.length < max && <Button type="button" variant="outline" onClick={() => picker.current?.click()}><Camera aria-hidden="true" />{photos.length ? t("photo.another") : label}</Button>}
      <p className="text-sm text-muted-foreground">{t("photo.hint", { max })}</p>
      <input ref={picker} type="file" accept="image/*" multiple={!camera} capture={camera ? "environment" : undefined} hidden aria-label={label}
        onChange={(event) => { const files = [...(event.target.files ?? [])]; event.target.value = ""; if (files.length) onAdd(files); }} />
    </div>
  );
}
