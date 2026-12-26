"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useLive } from "@/components/use-live";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/browser";

const Unread = createContext<{ count: number; look: () => void }>({ count: 0, look: () => {} });
export const useUnread = () => useContext(Unread);

/** Keeps the number on the bell right on every page, without loading the page again. */
export function UnreadProvider({ userId, initial, children }: { userId: string; initial: number; children: ReactNode }) {
  const [known, setKnown] = useState({ initial, count: initial });
  const look = useCallback(async () => {
    const { count, error } = await createClient().from("notifications").select("id", { count: "exact", head: true }).is("read_at", null);
    if (!error) setKnown({ initial, count: count ?? 0 });
  }, [initial]);
  useLive([{ table: "notifications", filter: `user_id=eq.${userId}` }], 120, () => void look());
  // A newer number from the server replaces what this device counted.
  const count = known.initial === initial ? known.count : initial;
  const value = useMemo(() => ({ count, look: () => void look() }), [count, look]);
  return <Unread value={value}>{children}</Unread>;
}

/** Decoration for the eye, words for a screen reader. */
export function UnreadBadge({ className }: { className?: string }) {
  const { count } = useUnread();
  if (count === 0) return null;
  return (
    <>
      <span aria-hidden="true" className={`flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs leading-none font-semibold text-primary-foreground tabular-nums ${className ?? ""}`}>{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{t(count === 1 ? "inbox.oneUnread" : "inbox.unread", { n: count })}</span>
    </>
  );
}
