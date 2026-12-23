"use client";

import { Button } from "@/components/ui/button";
import { dropAllDrafts } from "@/features/issues/draft";
import { t } from "@/lib/i18n";
import { signOut } from "./actions";

/** Signs out, and leaves nothing written on this phone. */
export function SignOutButton({ variant }: { variant: "outline" | "ghost" }) {
  return <form action={signOut} onSubmit={dropAllDrafts}><Button type="submit" variant={variant}>{t("me.signOut")}</Button></form>;
}
