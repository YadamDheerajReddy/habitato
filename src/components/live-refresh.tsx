"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

export type Watch = { table: "memberships" | "issues" | "issue_events" | "comments"; filter: string };

/** Several changes often arrive together: a move writes the issue and its history. */
const SETTLE_MS = 250;

/**
 * Loads the page again when something it shows changes. Row security decides which changes reach this
 * person. The connection closes on leaving the page, and while it is hidden. The timer covers phones
 * and networks that drop the connection without saying so.
 */
export function LiveRefresh({ watch, everySeconds }: { watch: Watch[]; everySeconds: number }) {
  const router = useRouter();
  const key = JSON.stringify(watch);
  useEffect(() => {
    const supabase = createClient();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let soon: ReturnType<typeof setTimeout> | undefined;
    let gone = false;
    const refresh = () => {
      clearTimeout(soon);
      soon = setTimeout(() => { if (document.visibilityState === "visible" && navigator.onLine) router.refresh(); }, SETTLE_MS);
    };
    const open = async () => {
      // The connection must know who is asking before it asks, or every row is hidden from it.
      await supabase.realtime.setAuth();
      if (gone || channel || document.visibilityState !== "visible") return;
      channel = supabase.channel(`watch:${crypto.randomUUID()}`);
      for (const { table, filter } of JSON.parse(key) as Watch[]) channel.on("postgres_changes", { event: "*", schema: "public", table, filter }, refresh);
      // Once it is listening, look again: something may have changed while the page was loading.
      channel.on("system", {}, (message: { status?: string }) => { if (message.status === "ok") refresh(); }).subscribe();
    };
    const close = () => {
      if (channel) void supabase.removeChannel(channel);
      channel = undefined;
    };
    const visibility = () => {
      if (document.visibilityState !== "visible") return close();
      refresh();
      void open();
    };
    void open();
    const timer = setInterval(refresh, everySeconds * 1000);
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("online", refresh);
    return () => {
      gone = true;
      clearInterval(timer);
      clearTimeout(soon);
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("online", refresh);
      close();
    };
  }, [key, everySeconds, router]);
  return null;
}
