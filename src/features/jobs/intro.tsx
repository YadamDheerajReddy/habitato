"use client";

import { useState, useSyncExternalStore } from "react";
import { Camera, Check, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

const KEY = "habitato:jobs-intro";
const never = () => () => {};
/** Storage can be turned off. Then the steps show each time, which does no harm. */
function read() {
  try { return localStorage.getItem(KEY) === "seen"; } catch { return false; }
}

const steps = [{ key: "start", icon: Play }, { key: "photo", icon: Camera }, { key: "fixed", icon: Check }] as const;

/** Three steps for someone new, until they say they have read them (document 05, section 4). */
export function JobsIntro() {
  const seen = useSyncExternalStore(never, read, () => true);
  const [closed, setClosed] = useState(false);
  if (seen || closed) return null;
  return (
    <section aria-labelledby="intro" className="grid gap-4 rounded-lg bg-status-info-bg p-5 text-status-info">
      <h2 id="intro" className="type-section">{t("jobs.introTitle")}</h2>
      <ol className="grid gap-3 text-lg">
        {steps.map(({ key, icon: Icon }) => <li key={key} className="flex items-center gap-3"><Icon aria-hidden="true" className="size-6 shrink-0" />{t(`jobs.intro.${key}`)}</li>)}
      </ol>
      <Button className="justify-self-start" onClick={() => { setClosed(true); try { localStorage.setItem(KEY, "seen"); } catch { /* It will show again next time. */ } }}>{t("jobs.gotIt")}</Button>
    </section>
  );
}
