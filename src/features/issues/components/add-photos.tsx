"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import type { PhotoKind } from "../schema";
import { PhotoField } from "./photo-field";
import { usePhotos } from "./use-photos";

const EACH_TIME = 3;

/** One more photo on an issue that is still open: from the reporter, or from whoever fixes it before starting. */
export function AddPhotos({ issue, kind }: { issue: string; kind: PhotoKind }) {
  const router = useRouter();
  const { photos, add, remove, send } = usePhotos(kind, EACH_TIME);
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const waiting = photos.filter((photo) => photo.state !== "sent");
  const press = () => start(async () => {
    setProblem(undefined);
    if (!(await send(issue))) return setProblem(t("photo.oneFailed"));
    photos.forEach((photo) => remove(photo.id));
    router.refresh();
  });
  return (
    <div className="grid justify-items-start gap-3">
      <PhotoField photos={waiting} onAdd={add} onRemove={remove} max={EACH_TIME} label={t("photo.addMore")} />
      {waiting.length > 0 && <Button disabled={pending || waiting.some((photo) => photo.state === "preparing")} onClick={press}>{t(pending ? "form.sending" : "photo.send")}</Button>}
      {problem && <p role="alert" className="text-sm text-late">{problem}</p>}
    </div>
  );
}
