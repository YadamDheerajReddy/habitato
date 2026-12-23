import type { Metadata } from "next";
import { z } from "zod";
import { getCategories, getPlaces } from "@/features/community/queries";
import { ReportForm } from "@/features/issues/components/report-form";
import { getCommunity, getHome } from "@/features/issues/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("report.title") };

export default async function ReportPage({ params, searchParams }: PageProps<"/c/[slug]/report">) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const wanted = z.uuid().safeParse((await searchParams).place).data;
  const [community, places, categories, home] = await Promise.all([
    getCommunity(member.community_id), getPlaces(member.community_id), getCategories(member.community_id), getHome(member.member_id),
  ]);
  return (
    <ReportForm key={wanted} community={member.community_id} member={member.member_id} slug={slug} home={home} contacts={community.contacts}
      scanned={places.find((place) => place.id === wanted)?.id ?? null}
      places={places.map(({ id, name, kind, label, blockId, floor }) => ({ id, name, kind, label, blockId, floor }))}
      categories={categories.filter((item) => item.is_active).map(({ id, key, name, icon, default_priority, is_sensitive }) => ({ id, key, name, icon, default_priority, is_sensitive }))} />
  );
}
