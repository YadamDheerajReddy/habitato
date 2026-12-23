"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/browser";

/**
 * Loads the page again when a membership changes. The timer covers phones and networks
 * that drop the live connection.
 */
export function LiveRefresh({ filter, everySeconds }: { filter: string; everySeconds: number }) {
  const router = useRouter();
  useEffect(() => {
    const supabase = createClient();
    const refresh = () => {
      if (document.visibilityState === "visible" && navigator.onLine) router.refresh();
    };
    const channel = supabase
      .channel(`memberships:${filter}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "memberships", filter }, refresh)
      .subscribe();
    const timer = setInterval(refresh, everySeconds * 1000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      void supabase.removeChannel(channel);
    };
  }, [filter, everySeconds, router]);
  return null;
}
