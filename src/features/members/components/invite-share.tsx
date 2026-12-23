"use client";

import { useState, useSyncExternalStore } from "react";
import { Copy, MessageCircle, Share2 } from "lucide-react";
import { Qr } from "@/components/qr";
import { Button } from "@/components/ui/button";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { joinLink, showCode } from "../codes";

const never = () => () => {};

type Props = { code: string; community: string; type: CommunityType; name?: string; place?: string | null };

/** A large QR code to hold up, and the phone's own ways to send the link. */
export function InviteShare({ code, community, type, name, place }: Props) {
  const [copied, setCopied] = useState(false);
  const canShare = useSyncExternalStore(never, () => typeof navigator.share === "function", () => false);
  const link = joinLink(window.location.origin, code);
  const text = name ? t("invite.message", { name, community, place: place ? `, ${place}` : "" }) : t("invite.openMessage", { community, unit: t(`words.${type}.unit`) });

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setCopied(false); // The link itself is on screen and can be selected by hand.
    }
  }

  return (
    <div className="grid w-full gap-4">
      <Qr value={link} label={t("invite.qr", { community })} className="mx-auto w-full max-w-60 border" />
      <div className="grid gap-1 text-center">
        <p className="text-sm text-muted-foreground">{t("invite.orCode")}</p>
        <p className="font-mono text-xl font-semibold select-all">{showCode(code)}</p>
        <p className="text-sm break-all text-muted-foreground select-all">{link}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {canShare && (
          <Button onClick={() => void navigator.share({ title: community, text, url: link }).catch(() => {})}>
            <Share2 aria-hidden="true" />{t("invite.share")}
          </Button>
        )}
        <Button variant={canShare ? "outline" : "default"} asChild>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${link}`)}`} target="_blank" rel="noopener noreferrer">
            <MessageCircle aria-hidden="true" />{t("invite.whatsapp")}
          </a>
        </Button>
        <Button variant="outline" onClick={copy}><Copy aria-hidden="true" />{t(copied ? "invite.copied" : "invite.copy")}</Button>
      </div>
      <p role="status" className="sr-only">{copied ? t("invite.copied") : ""}</p>
    </div>
  );
}
