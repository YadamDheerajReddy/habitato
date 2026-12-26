import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { BackLink } from "@/components/back-link";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import { SignOutButton } from "@/features/auth/sign-out-button";
import { photoLinks } from "@/features/community/queries";
import { PushSettings } from "@/features/inbox/components/push-settings";
import { ProfileForm } from "@/features/me/profile-form";
import { t } from "@/lib/i18n";
import { startPath } from "@/lib/paths";
import { lastPlace, myPlaces, requireUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";
import { readTheme, THEME_COOKIE } from "@/lib/theme";

export const metadata: Metadata = { title: t("nav.me") };

export default async function MePage() {
  const userId = await requireUser();
  const supabase = await createClient();
  const [{ data: me, error }, places, last, store] = await Promise.all([
    supabase.from("profiles").select("full_name, avatar_path, locale").eq("id", userId).single(), myPlaces(), lastPlace(), cookies(),
  ]);
  if (error) throw new Error("Could not read the profile");
  const photo = me.avatar_path ? (await photoLinks([me.avatar_path])).get(me.avatar_path) : undefined;
  const shown = places.filter((place) => place.status !== "left" && place.status !== "declined");
  return (
    <main className="mx-auto grid max-w-xl gap-10 px-4 pt-4 pb-16">
      <div className="grid gap-4">
        <BackLink href={last ? startPath(last.slug, last.role) : "/start"}>{last?.name ?? t("states.goHome")}</BackLink>
        <h1 className="type-title">{t("nav.me")}</h1>
        <ProfileForm userId={userId} name={me.full_name} locale={me.locale} photo={photo} />
      </div>
      <section className="grid gap-3" aria-labelledby="places">
        <h2 id="places" className="type-section">{t("me.places")}</h2>
        {shown.length > 0 && (
          <ul className="divide-y rounded-md border bg-card">
            {shown.map((place) => (
              <li key={place.slug}>
                <Link href={place.status === "active" ? startPath(place.slug, place.role) : `/access/${place.slug}`} className="block px-4 py-3 hover:bg-subtle">
                  <span className="block font-semibold">{place.name}</span>
                  <span className="block text-sm text-muted-foreground">
                    {[t(`role.${place.type}.${place.role}`), place.place, place.status === "pending" ? t("start.waiting") : place.status === "suspended" ? t("start.paused") : null].filter(Boolean).join(". ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild><Link href="/join">{t("start.join")}</Link></Button>
          <Button variant="ghost" asChild><Link href="/new">{t("start.new")}</Link></Button>
        </div>
      </section>
      <PushSettings />
      <section className="grid gap-3">
        <h2 className="type-section">{t("theme.label")}</h2>
        <ThemeSwitch initial={readTheme(store.get(THEME_COOKIE)?.value)} />
      </section>
      <SignOutButton variant="outline" />
      <Toaster position="top-center" />
    </main>
  );
}
