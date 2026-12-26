"use client";

import { useRouter } from "next/navigation";
import { useLive, type Watch } from "./use-live";

/** Loads the page again when something it shows changes. */
export function LiveRefresh({ watch, everySeconds }: { watch: Watch[]; everySeconds: number }) {
  const router = useRouter();
  useLive(watch, everySeconds, () => router.refresh());
  return null;
}
