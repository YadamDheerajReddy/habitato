"use client";

import { useSyncExternalStore } from "react";
import { WifiOff } from "lucide-react";
import { t } from "@/lib/i18n";

const subscribe = (notify: () => void) => {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
};

export function OfflineNotice() {
  return (
    <p className="flex items-center self-start gap-2 rounded-md bg-status-neutral-bg px-3 py-2 text-sm text-status-neutral">
      <WifiOff aria-hidden="true" className="size-4 shrink-0" />
      {t("states.offline")}
    </p>
  );
}

/** Appears only while the device is offline, and is read out politely. */
export function OfflineLabel() {
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return (
    <div role="status" className="fixed inset-x-4 bottom-20 z-40 flex justify-center md:bottom-4">
      {!online && <OfflineNotice />}
    </div>
  );
}
