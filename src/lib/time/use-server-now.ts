"use client";

import { useEffect, useState } from "react";

const TICK_MS = 15_000;

/**
 * The server's time, moving on. Only the time that has passed is measured on this device, so a phone
 * with the wrong clock still shows the right countdown.
 */
export function useServerNow(server: string): Date {
  const [moved, setMoved] = useState({ server, by: 0 });
  useEffect(() => {
    const start = Date.now();
    const tick = () => setMoved({ server, by: Math.max(0, Date.now() - start) });
    const timer = setInterval(tick, TICK_MS);
    // Timers sleep while the page is hidden.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [server]);
  return new Date(new Date(server).getTime() + (moved.server === server ? moved.by : 0));
}
