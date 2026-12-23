import type { Metadata } from "next";
import Link from "next/link";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { getCategories, getPlaces } from "@/features/community/queries";
import { IssueList } from "@/features/issues/components/issue-list";
import { getCommunity, listIssues } from "@/features/issues/queries";
import { filterSchema } from "@/features/issues/schema";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("nav.mine") };

const tabs = [["reported", "mine.reported"], ["supported", "mine.supported"]] as const;

export default async function MyIssuesPage({ params, searchParams }: PageProps<"/c/[slug]/mine">) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const query = await searchParams;
  const show = z.enum(["reported", "supported"]).catch("reported").parse(query.show);
  const { after } = filterSchema.parse({ after: query.after });
  const [community, categories, places, { issues, next }] = await Promise.all([
    getCommunity(member.community_id), getCategories(member.community_id), getPlaces(member.community_id), listIssues(member.community_id, { state: "all", after }, show),
  ]);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <BackLink href={`/c/${slug}/issues`}>{t("nav.issues")}</BackLink>
        <h1 className="type-title">{t("nav.mine")}</h1>
      </div>
      <nav aria-label={t("nav.mine")} className="border-b">
        <ul className="flex gap-1">
          {tabs.map(([key, label]) => (
            <li key={key}>
              <Link href={`/c/${slug}/mine${key === "supported" ? "?show=supported" : ""}`} aria-current={show === key ? "page" : undefined}
                className="flex min-h-11 items-center border-b-2 border-transparent px-3 text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground">
                {t(label)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {issues.length > 0 ? (
        <IssueList issues={issues} next={next} slug={slug} prefix={community.prefix} categories={categories} places={places} nextHref={(key) => `/c/${slug}/mine?show=${show}&after=${encodeURIComponent(key)}`} />
      ) : (
        <Message title={t(show === "reported" ? "mine.none" : "mine.noneSupported")} body={t(show === "reported" ? "mine.noneBody" : "mine.noneSupportedBody")} className="mx-0"
          action={<Button asChild><Link href={`/c/${slug}/${show === "reported" ? "report" : "issues"}`}>{t(show === "reported" ? "report.title" : "home.seeIssues")}</Link></Button>} />
      )}
    </div>
  );
}
