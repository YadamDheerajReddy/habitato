import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

/** For now: a welcome, and what an office needs to do next. The Living Elevation takes this place in Phase 6. */
export default async function HomePage({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const place = await requireMember(slug);
  const manages = place.role === "manager" || place.role === "admin";
  let waiting = 0;
  if (manages) {
    const supabase = await createClient();
    const { count, error } = await supabase.from("memberships").select("id", { count: "exact", head: true })
      .eq("community_id", place.community_id).eq("status", "pending");
    if (error) throw new Error("Could not count the requests");
    waiting = count ?? 0;
  }
  const welcome = (await searchParams).welcome === "1";
  const steps = [
    { href: `/c/${slug}/report`, title: t("report.title"), body: t("home.reportBody"), show: true },
    { href: `/c/${slug}/issues`, title: t("nav.issues"), body: t("home.issuesBody"), show: true },
    { href: `/c/${slug}/settings/people`, title: t("home.people"), body: t("home.peopleBody"), show: manages },
    { href: `/c/${slug}/settings/stickers`, title: t("home.stickers"), body: t("home.stickersBody"), show: place.role === "admin" },
    { href: `/c/${slug}/settings`, title: t("home.settings"), body: t("home.settingsBody"), show: place.role === "admin" },
  ].filter((step) => step.show);
  return (
    <div className="grid gap-8">
      <div className="grid gap-2">
        <h1 className="type-title">{welcome ? t("home.welcome", { community: place.name }) : place.name}</h1>
        {place.place && <p className="text-muted-foreground">{t("home.yourPlace", { place: place.place })}</p>}
        <p>{t("home.soon")}</p>
      </div>
      {waiting > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-active-bg px-4 py-3 text-status-active">
          <p className="font-semibold">{waiting === 1 ? t("home.oneWaiting") : t("home.manyWaiting", { n: waiting })}</p>
          <Button asChild><Link href={`/c/${slug}/settings/people`}>{t("home.seeRequests")}</Link></Button>
        </div>
      )}
      {steps.length > 0 && (
        <ul className="divide-y rounded-md border bg-card">
          {steps.map((step) => (
            <li key={step.href}>
              <Link href={step.href} className="flex items-center justify-between gap-4 px-4 py-3 hover:bg-subtle">
                <span><span className="block font-semibold">{step.title}</span><span className="block text-sm text-muted-foreground">{step.body}</span></span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
