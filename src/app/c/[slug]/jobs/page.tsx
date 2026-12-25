import type { Metadata } from "next";
import { LiveRefresh } from "@/components/live-refresh";
import { getPlaces } from "@/features/community/queries";
import { getWork } from "@/features/issues/queries";
import { Jobs } from "@/features/jobs/jobs";
import { t } from "@/lib/i18n";
import { requireMember, requireUser } from "@/lib/session";
import { whenText } from "@/lib/time/when";

export const metadata: Metadata = { title: t("nav.jobs") };

export default async function JobsPage({ params }: PageProps<"/c/[slug]/jobs">) {
  const { slug } = await params;
  const member = await requireMember(slug, "staff");
  const userId = await requireUser();
  const [{ cards, now, timezone }, places] = await Promise.all([getWork(member, userId, "mine"), getPlaces(member.community_id)]);
  const names = new Map(places.map((place) => [place.id, place.label]));
  return (
    <>
      {/* The whole community, not only this person's: a job that is taken away no longer matches their own filter. */}
      <LiveRefresh everySeconds={60} watch={[{ table: "issues", filter: `community_id=eq.${member.community_id}` }]} />
      <Jobs slug={slug} now={now.toISOString()} tools={{ type: member.type, zone: timezone, workers: [], minutes: null }}
        jobs={cards.map((card) => ({ ...card, place: (card.placeId && names.get(card.placeId)) || "", due: whenText(new Date(card.dueAt), now, timezone, t) }))} />
    </>
  );
}
