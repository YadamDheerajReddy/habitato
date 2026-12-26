"use client";

import { Button } from "@/components/ui/button";
import { dropAllDrafts } from "@/features/issues/draft";
import { turnOffPush } from "@/features/inbox/phone";
import { t } from "@/lib/i18n";
import { signOut } from "./actions";

/** Signs out, leaves nothing written on this phone, and stops its pushes: the next person may not be the same one. */
export function SignOutButton({ variant }: { variant: "outline" | "ghost" }) {
  const leave = async () => {
    dropAllDrafts();
    await turnOffPush();
    await signOut();
  };
  return <form action={leave}><Button type="submit" variant={variant}>{t("me.signOut")}</Button></form>;
}
