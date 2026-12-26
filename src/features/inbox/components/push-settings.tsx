"use client";

import { FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";
import { InstallSteps } from "./install-steps";
import { usePush } from "./use-push";

/** The one place to change your mind, and how to undo a "no" given to the browser. */
export function PushSettings() {
  const { state, problem, pending, turnOn, turnOff } = usePush();
  return (
    <section className="grid justify-items-start gap-3" aria-labelledby="push">
      <h2 id="push" className="type-section">{t("push.title")}</h2>
      {!state ? <Skeleton className="h-11 w-48" /> : (
        <>
          {state === "install" ? <InstallSteps /> : <p role="status">{t(`push.state.${state}`)}</p>}
          {state === "off" && <Button variant="outline" disabled={pending} onClick={turnOn}>{t(pending ? "form.sending" : "push.turnOn")}</Button>}
          {state === "on" && <Button variant="outline" disabled={pending} onClick={turnOff}>{t(pending ? "form.sending" : "push.turnOff")}</Button>}
        </>
      )}
      <FormError>{problem}</FormError>
      <p className="text-sm text-muted-foreground">{t("push.inboxStill")}</p>
    </section>
  );
}
