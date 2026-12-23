import type { Metadata } from "next";
import { CategoriesEditor } from "@/features/community/components/categories-editor";
import { SettingsNav } from "@/features/community/components/settings-nav";
import { getCategories, getTeam } from "@/features/community/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("settings.categories") };

export default async function CategoriesPage({ params }: PageProps<"/c/[slug]/settings/categories">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "admin");
  const [categories, team] = await Promise.all([getCategories(viewer.community_id), getTeam(viewer.community_id)]);
  return (
    <>
      <SettingsNav slug={slug} />
      <CategoriesEditor categories={categories} team={team.filter((person) => person.role !== "guard").map(({ userId, name }) => ({ id: userId, name }))} />
    </>
  );
}
