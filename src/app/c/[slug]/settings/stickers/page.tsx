import type { Metadata } from "next";
import { StickerSheet } from "@/features/community/components/sticker-sheet";
import { getPlaces } from "@/features/community/queries";
import { publicEnv } from "@/lib/env/public";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("sticker.title") };

export default async function StickersPage({ params }: PageProps<"/c/[slug]/settings/stickers">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "admin");
  const places = await getPlaces(viewer.community_id);
  return (
    <StickerSheet
      slug={slug}
      community={viewer.name}
      type={viewer.type}
      // Stickers stay on walls for years, so they carry the app's own address, not the one in the browser.
      origin={publicEnv.NEXT_PUBLIC_APP_URL.replace(/\/+$/, "")}
      places={places.map(({ id, kind, label, blockId, block, qr_token }) => ({ id, kind, label, blockId, block, token: qr_token }))}
    />
  );
}
