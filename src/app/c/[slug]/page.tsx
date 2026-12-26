import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import type { ElevationView } from "@/components/elevation/elevation";
import { LiveRefresh } from "@/components/live-refresh";
import { Button } from "@/components/ui/button";
import { getCategories, getPlaces } from "@/features/community/queries";
import { IssueList } from "@/features/issues/components/issue-list";
import { getCommunity, listIssues } from "@/features/issues/queries";
import { HomeElevation } from "@/features/pulse/home-elevation";
import { getPulse } from "@/features/pulse/queries";
import { homeSchema, VIEW_COOKIE, WOKE_COOKIE } from "@/features/pulse/schema";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: t("nav.home") };

const SHOWN = 8;

async function countWaiting(community: string) {
  const supabase = await createClient();
  const { count, error } = await supabase.from("memberships").select("id", { count: "exact", head: true }).eq("community_id", community).eq("status", "pending");
  if (error) throw new Error("Could not count the requests");
  return count ?? 0;
}

/** The building tells the story: how many windows are lit, then what needs this person, then the issues behind the windows. */
export default async function HomePage({ params, searchParams }: PageProps<"/c/[slug]">) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const { block, welcome } = homeSchema.parse(await searchParams);
  const manages = member.role === "manager" || member.role === "admin";
  const places = await getPlaces(member.community_id);
  const [community, categories, blocks, lit, own, requests, store] = await Promise.all([
    getCommunity(member.community_id), getCategories(member.community_id), getPulse(member.community_id, places),
    listIssues(member.community_id, { state: "lit", block }), listIssues(member.community_id, { state: "fixed" }, "reported"),
    manages ? countWaiting(member.community_id) : 0, cookies(),
  ]);
  const picked = blocks.find((item) => item.id === block) ?? null;
  const yours = own.issues.filter((issue) => issue.status === "resolved");
  const sum = (key: "open" | "overdue" | "waiting" | "fixed") => blocks.reduce((total, item) => total + item[key], 0);
  const [windows, late, waiting, fixed] = [sum("open") + sum("waiting"), sum("overdue"), sum("waiting"), sum("fixed")];
  const headline = [
    windows === 0 ? t("elevation.allDark") : t(windows === 1 ? "elevation.oneLit" : "elevation.lit", { n: windows }),
    [
      windows === 0 && t("elevation.allDarkBody"),
      late > 0 && t(late === 1 ? "elevation.oneLate" : "elevation.late", { n: late }),
      waiting > 0 && t(waiting === 1 ? "elevation.oneToConfirm" : "elevation.toConfirm", { n: waiting }),
      fixed > 0 && t(fixed === 1 ? "elevation.oneFixed" : "elevation.fixed", { n: fixed }),
    ].filter(Boolean).join(" "),
  ].filter((line) => line !== "");
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: community.timezone }).format(new Date());
  const view: ElevationView = store.get(VIEW_COOKIE)?.value === "list" ? "list" : "picture";
  const steps = welcome === "1" ? [
    { href: `/c/${slug}/report`, title: t("report.title"), body: t("home.reportBody"), show: true },
    { href: `/c/${slug}/settings/people`, title: t("home.people"), body: t("home.peopleBody"), show: manages },
    { href: `/c/${slug}/settings/stickers`, title: t("home.stickers"), body: t("home.stickersBody"), show: member.role === "admin" },
    { href: `/c/${slug}/settings`, title: t("home.settings"), body: t("home.settingsBody"), show: member.role === "admin" },
  ].filter((step) => step.show) : [];
  const list = { slug, prefix: community.prefix, categories, places, next: null, nextHref: () => "" };

  return (
    <div className="grid gap-8">
      <LiveRefresh everySeconds={300} watch={[{ table: "issues", filter: `community_id=eq.${member.community_id}` }]} />
      <div className="grid gap-1">
        <h1 className="type-title">{welcome === "1" ? t("home.welcome", { community: member.name }) : member.name}</h1>
        {member.place && <p className="text-muted-foreground">{t("home.yourPlace", { place: member.place })}</p>}
      </div>
      {requests > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md bg-status-active-bg px-4 py-3 text-status-active">
          <p className="font-semibold">{requests === 1 ? t("home.oneWaiting") : t("home.manyWaiting", { n: requests })}</p>
          <Button asChild><Link href={`/c/${slug}/settings/people`}>{t("home.seeRequests")}</Link></Button>
        </div>
      )}
      {steps.length > 0 && <Steps steps={steps} />}
      <HomeElevation blocks={blocks} picked={picked?.id ?? null} view={view} wake={store.get(WOKE_COOKIE)?.value !== today} today={today} headline={headline}>
        <div className="grid gap-8">
          {yours.length > 0 && (
            <section aria-labelledby="yours" className="grid gap-3">
              <h2 id="yours" className="type-section">{t("home.needsYou")}</h2>
              <p className="text-muted-foreground">{t("home.needsYouBody")}</p>
              <IssueList issues={yours} {...list} />
            </section>
          )}
          <section aria-labelledby="behind" className="grid gap-3">
            <h2 id="behind" className="type-section">{picked ? t("home.behindIn", { place: picked.name }) : t("home.behind")}</h2>
            {lit.issues.length > 0 ? <IssueList issues={lit.issues.slice(0, SHOWN)} {...list} />
              : <p className="text-muted-foreground">{(picked ? picked.open + picked.waiting : windows) > 0 ? t("home.onlyPrivate") : picked ? t("issues.noneOpen", { place: picked.name }) : t("issues.noneOpenBody")}</p>}
            {lit.issues.length > 0 && (picked ? picked.open + picked.waiting : windows) > lit.issues.length && !lit.next && <p className="text-sm text-muted-foreground">{t("home.somePrivate")}</p>}
            <Button asChild variant="outline" className="justify-self-start"><Link href={`/c/${slug}/issues${picked ? `?block=${picked.id}` : ""}`}>{t("home.seeAll")}</Link></Button>
          </section>
          <Steps steps={[{ href: `/c/${slug}/transparency`, title: t("nav.transparency"), body: t("home.transparencyBody") }]} />
        </div>
      </HomeElevation>
    </div>
  );
}

function Steps({ steps }: { steps: { href: string; title: string; body: string }[] }) {
  return (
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
  );
}
