"use client";

import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

/** Keeps the menu on screen, so the person can go somewhere else. */
export default function CommunityError({ reset }: { error: Error; reset: () => void }) {
  return <Message heading="h1" title={t("states.errorTitle")} body={t("states.errorBody")} action={<Button onClick={reset}>{t("states.tryAgain")}</Button>} />;
}
