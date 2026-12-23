import type { Metadata } from "next";
import { getPlaces } from "@/features/community/queries";
import { PosterMaker } from "@/features/members/components/poster-maker";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("poster.title") };

export default async function PostersPage({ params }: PageProps<"/c/[slug]/settings/people/posters">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "manager", "admin");
  const blocks = (await getPlaces(viewer.community_id)).filter((place) => place.kind === "block").map(({ id, name }) => ({ id, name }));
  return <PosterMaker community={{ id: viewer.community_id, name: viewer.name, slug, type: viewer.type }} blocks={blocks} />;
}
