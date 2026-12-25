"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { Search } from "lucide-react";
import type { Viewer } from "@/components/shell/navigation";
import { t } from "@/lib/i18n";

// Loaded the first time it is opened.
const CommandList = dynamic(() => import("./command-list"), { ssr: false });

/** "Search or jump to". Ctrl K, or Command K on a Mac, opens it from any page. */
export function CommandBox({ community, slug, viewer }: { community: string; slug: string; viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  const [used, setUsed] = useState(false);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k" || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      event.preventDefault();
      setUsed(true);
      setOpen((now) => !now);
    };
    document.addEventListener("keydown", press);
    return () => document.removeEventListener("keydown", press);
  }, []);
  return (
    <>
      <button type="button" onClick={() => { setUsed(true); setOpen(true); }} aria-keyshortcuts="Control+K Meta+K"
        className="flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-lg text-muted-foreground hover:bg-subtle lg:border lg:border-input lg:bg-card lg:px-3">
        <Search aria-hidden="true" className="size-5" />
        <span className="sr-only lg:not-sr-only">{t("find.open")}</span>
        <kbd aria-hidden="true" className="ml-4 hidden text-sm lg:inline">{t("find.key")}</kbd>
      </button>
      {used && <CommandList open={open} onOpenChange={setOpen} community={community} slug={slug} viewer={viewer} />}
    </>
  );
}
