import type { Metadata } from "next";
import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { getCategories, getPlaces } from "@/features/community/queries";
import { IssueFilters } from "@/features/issues/components/issue-filters";
import { IssueList } from "@/features/issues/components/issue-list";
import { getCommunity, listIssues } from "@/features/issues/queries";
import { filterSchema } from "@/features/issues/schema";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("nav.issues") };

export default async function IssuesPage({ params, searchParams }: PageProps<"/c/[slug]/issues">) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const filters = filterSchema.parse(await searchParams);
  const [community, categories, places, { issues, next }] = await Promise.all([
    getCommunity(member.community_id), getCategories(member.community_id), getPlaces(member.community_id), listIssues(member.community_id, filters),
  ]);
  const blocks = places.filter((place) => place.kind === "block");
  const block = blocks.find((item) => item.id === filters.block);
  const plain = !filters.q && !filters.category && filters.state === "open";
  const address = (after?: string) => {
    const query = new URLSearchParams(Object.entries({ ...filters, after }).filter((entry): entry is [string, string] => !!entry[1]));
    return `/c/${slug}/issues?${query}`;
  };
  // The command box can point at a floor, a flat or a gate, which the list of blocks leaves out.
  const inside = places.find((place) => place.id === filters.block && place.kind !== "block");
  // The community's own id stands for everything outside its blocks, as on Home.
  const shared = places.some((place) => place.parent_id === null && place.kind !== "block") ? [{ id: member.community_id, name: t("elevation.shared") }] : [];
  return (
    <div className="grid gap-6">
      <LiveRefresh everySeconds={300} watch={[{ table: "issues", filter: `community_id=eq.${member.community_id}` }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-title">{t("nav.issues")}</h1>
        <Button asChild variant="outline" className="md:hidden"><Link href={`/c/${slug}/mine`}>{t("nav.mine")}</Link></Button>
      </div>
      {/* The key empties the search box when the filters are cleared. */}
      <IssueFilters key={filters.q} filters={filters} blocks={[...blocks.map(({ id, name }) => ({ id, name })), ...shared, ...(inside ? [{ id: inside.id, name: inside.label }] : [])]}
        categories={categories.filter((category) => !category.is_sensitive).map(({ id, name }) => ({ id, name }))} />
      {issues.length > 0 ? (
        <IssueList issues={issues} next={next} slug={slug} prefix={community.prefix} categories={categories} places={places} nextHref={address} />
      ) : filters.after ? (
        <Message title={t("issues.end")} action={<Button asChild variant="outline"><Link href={address()}>{t("issues.newest")}</Link></Button>} className="mx-0" />
      ) : plain ? (
        <Message title={t("issues.noneOpen", { place: block?.name ?? inside?.label ?? shared.find((item) => item.id === filters.block)?.name ?? member.name })} body={t("issues.noneOpenBody")} className="mx-0"
          action={<Button asChild><Link href={`/c/${slug}/report`}>{t("report.title")}</Link></Button>} />
      ) : (
        <Message title={t("issues.noneMatch")} body={t("people.noneMatchBody")} className="mx-0" action={<Button asChild variant="outline"><Link href={`/c/${slug}/issues`}>{t("issues.clear")}</Link></Button>} />
      )}
      {issues.length > 0 && filters.after && <Link href={address()} className="justify-self-start font-semibold text-ring underline-offset-4 hover:underline">{t("issues.newest")}</Link>}
    </div>
  );
}
