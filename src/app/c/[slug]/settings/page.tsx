import type { Metadata } from "next";
import { PlacesEditor } from "@/features/community/components/places-editor";
import { SettingsNav } from "@/features/community/components/settings-nav";
import { getPlaces } from "@/features/community/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("nav.settings") };

export default async function PlacesPage({ params }: PageProps<"/c/[slug]/settings">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "admin");
  const places = await getPlaces(viewer.community_id);
  return (
    <>
      <SettingsNav slug={slug} />
      <PlacesEditor community={viewer.community_id} slug={slug} type={viewer.type}
        places={places.map(({ id, parent_id, kind, name, label, is_gate }) => ({ id, parent: parent_id, kind, name, label, isGate: is_gate }))} />
    </>
  );
}
