import type { Metadata } from "next";
import { getPlaces } from "@/features/community/queries";
import { ImportSheet } from "@/features/members/components/import-sheet";
import { today } from "@/features/members/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("import.title") };

export default async function ImportPage({ params }: PageProps<"/c/[slug]/settings/people/import">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "manager", "admin");
  const units = (await getPlaces(viewer.community_id)).filter((place) => place.kind === "unit").map(({ id, name, block }) => ({ id, name, block: block ?? "" }));
  return <ImportSheet community={{ id: viewer.community_id, name: viewer.name, slug, type: viewer.type }} units={units} today={today()} />;
}
