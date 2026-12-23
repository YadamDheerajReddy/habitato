import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { startPath } from "@/lib/paths";
import { lastPlace, myPlaces } from "@/lib/session";

export const metadata: Metadata = { title: t("start.title") };

/** After signing in: straight to the community, or two ways to get one. */
export default async function StartPage() {
  const place = await lastPlace();
  if (place) redirect(startPath(place.slug, place.role));
  const waiting = (await myPlaces()).filter((item) => item.status === "pending" || item.status === "suspended");
  return (
    <div className="grid gap-8">
      <h1 className="type-title">{t("start.title")}</h1>
      {waiting.map((item) => (
        <Link key={item.slug} href={`/access/${item.slug}`} className="rounded-md border bg-card px-4 py-3 hover:border-ring">
          <span className="block font-semibold">{item.name}</span>
          <span className="text-sm text-muted-foreground">{t(item.status === "pending" ? "start.waiting" : "start.paused")}</span>
        </Link>
      ))}
      <section className="grid justify-items-start gap-3">
        <h2 className="type-section">{t("start.joinTitle")}</h2>
        <p>{t("start.joinBody")}</p>
        <Button asChild size="lg"><Link href="/join">{t("start.join")}</Link></Button>
      </section>
      <section className="grid justify-items-start gap-3 border-t pt-8">
        <h2 className="type-section">{t("start.newTitle")}</h2>
        <p>{t("start.newBody")}</p>
        <Button asChild size="lg" variant="outline"><Link href="/new">{t("start.new")}</Link></Button>
      </section>
    </div>
  );
}
