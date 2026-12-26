"use client";

import { useState } from "react";
import { BellRing } from "lucide-react";
import { FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { rememberAsked, wasAsked } from "../phone";
import { InstallSteps } from "./install-steps";
import { usePush } from "./use-push";

/** Asked once, and only after a report, when the reason is plain (document 05, section 11). */
export function PushAsk() {
  const { state, problem, pending, turnOn } = usePush();
  const [asking, setAsking] = useState(() => !wasAsked());
  const [tapped, setTapped] = useState(false);
  if (!asking || !state || state === "none") return null;
  if (state === "on" || state === "blocked") return tapped ? <p role="status">{t(state === "on" ? "push.on" : "push.blocked")}</p> : null;
  return (
    <section className="grid w-full justify-items-start gap-3 rounded-md border bg-card p-4" aria-labelledby="ask">
      <h2 id="ask" className="flex items-center gap-2 font-semibold"><BellRing aria-hidden="true" className="size-5 shrink-0" />{t("push.ask")}</h2>
      {state === "install" ? <InstallSteps /> : <p className="text-muted-foreground">{t("push.askBody")}</p>}
      <FormError>{problem}</FormError>
      <div className="flex flex-wrap gap-2">
        {state === "off" && <Button variant="outline" disabled={pending} onClick={() => { setTapped(true); turnOn(); }}>{t(pending ? "form.sending" : "push.yes")}</Button>}
        <Button variant="ghost" disabled={pending} onClick={() => { rememberAsked(); setAsking(false); }}>{t(state === "install" ? "push.gotIt" : "push.notNow")}</Button>
      </div>
    </section>
  );
}
