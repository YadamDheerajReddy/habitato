"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PushAsk } from "@/features/inbox/components/push-ask";
import { t } from "@/lib/i18n";
import type { PickedPhoto } from "./use-photos";

export type Sent = { id: string; number: number; code: string; owner: string | null; reply: string };
type Props = { sent: Sent; slug: string; photos: PickedPhoto[]; onRetry: (photo: PickedPhoto) => void; onAgain: () => void };

/** The issue exists by now. Photos follow, and each can be tried again. */
export function ReportSent({ sent, slug, photos, onRetry, onAgain }: Props) {
  const title = useRef<HTMLHeadingElement>(null);
  useEffect(() => title.current?.focus(), []);
  const used = photos.filter((photo) => photo.state !== "unreadable");
  const failed = used.filter((photo) => photo.state === "failed").length;
  const waiting = used.some((photo) => photo.state === "sending" || photo.state === "ready");
  return (
    <div className="grid max-w-xl justify-items-start gap-6">
      <div className="grid gap-2">
        <CircleCheck aria-hidden="true" className="size-10 text-ok" />
        <h1 ref={title} tabIndex={-1} className="type-title outline-none">{t("report.sent", { code: sent.code })}</h1>
        <p>{t("report.reply", { time: sent.reply })}</p>
        <p>{sent.owner ? t("issue.has", { name: sent.owner }) : t("report.noOwner")}</p>
      </div>
      {used.length > 0 && (
        <section className="grid gap-3" aria-label={t("issue.photos")}>
          <p role="status">
            {waiting ? t("photo.sending") : failed ? t(failed === 1 ? "photo.oneFailed" : "photo.someFailed", { n: failed }) : t(used.length === 1 ? "photo.oneSent" : "photo.allSent", { n: used.length })}
          </p>
          <ul className="flex flex-wrap gap-3">
            {used.map((photo) => (
              <li key={photo.id} className="grid w-28 justify-items-center gap-1 text-center text-sm">
                {/* eslint-disable-next-line @next/next/no-img-element -- a picture still on this phone */}
                <img src={photo.preview} alt={t("photo.number", { n: photos.indexOf(photo) + 1 })} className="size-24 rounded-md border object-cover" />
                {photo.state === "failed"
                  ? <Button variant="outline" onClick={() => onRetry(photo)} aria-label={t("photo.retry", { n: photos.indexOf(photo) + 1 })}>{t("states.tryAgain")}</Button>
                  : <span className="text-muted-foreground">{t(photo.state === "sent" ? "photo.sentOne" : "form.sending")}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <PushAsk />
      <div className="flex flex-wrap gap-2">
        <Button asChild><Link href={`/c/${slug}/issues/${sent.number}`}>{t("report.open")}</Link></Button>
        <Button variant="outline" onClick={onAgain}>{t("report.another")}</Button>
      </div>
    </div>
  );
}
