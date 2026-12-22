"use client";

import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="px-4">
      <Message
        heading="h1"
        title={t("states.errorTitle")}
        body={t("states.errorBody")}
        action={<Button onClick={reset}>{t("states.tryAgain")}</Button>}
      />
    </main>
  );
}
