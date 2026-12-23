import type { Metadata } from "next";
import { z } from "zod";
import { Message } from "@/components/states/message";
import { MapPin } from "lucide-react";
import { getPlaces } from "@/features/community/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("nav.report") };

/** The form itself is Phase 3. Until then this shows that a sticker opened the right place. */
export default async function ReportPage({ params, searchParams }: PageProps<"/c/[slug]/report">) {
  const member = await requireMember((await params).slug);
  const wanted = z.uuid().safeParse((await searchParams).place);
  const place = wanted.success ? (await getPlaces(member.community_id)).find((item) => item.id === wanted.data) : undefined;
  return (
    <>
      <Message heading="h1" title={t("nav.report")} body={t("states.notBuilt")} className="mx-0 pb-6"
        action={place && (
          <p className="flex items-center gap-2 rounded-md border bg-card px-4 py-3 font-semibold text-foreground">
            <MapPin aria-hidden="true" className="size-5 text-ring" />
            <span>{t("report.at", { place: place.label })}</span>
          </p>
        )}
      />
    </>
  );
}
