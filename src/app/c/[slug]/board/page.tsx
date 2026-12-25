import type { Metadata } from "next";
import { LiveRefresh } from "@/components/live-refresh";
import { Board } from "@/features/board/board";
import { getPlaces } from "@/features/community/queries";
import { CARD_LIMIT, getFixMinutes, getWarning, getWork, getWorkers } from "@/features/issues/queries";
import { isOpen } from "@/features/issues/work";
import { t } from "@/lib/i18n";
import { requireMember, requireUser } from "@/lib/session";
import { whenText } from "@/lib/time/when";

export const metadata: Metadata = { title: t("nav.board") };

export default async function BoardPage({ params }: PageProps<"/c/[slug]/board">) {
  const { slug } = await params;
  const member = await requireMember(slug, "manager", "admin");
  const userId = await requireUser();
  const [{ cards, total, now, timezone }, places, workers, minutes] = await Promise.all([
    getWork(member, userId, "everyone"), getPlaces(member.community_id), getWorkers(member.community_id), getFixMinutes(member.community_id),
  ]);
  const names = new Map(places.map((place) => [place.id, place.label]));
  const late = cards.filter((card) => isOpen(card.status) && card.status !== "on_hold" && new Date(card.dueAt) <= now);
  const warning = late[0] ? await getWarning(late[0].id) : null;
  const level = warning && (String(warning.level) as "1" | "2" | "3");
  return (
    <>
      <LiveRefresh everySeconds={60} watch={[{ table: "issues", filter: `community_id=eq.${member.community_id}` }, { table: "memberships", filter: `community_id=eq.${member.community_id}` }]} />
      <Board slug={slug} community={member.name} now={now.toISOString()} tools={{ type: member.type, zone: timezone, workers, minutes }}
        cards={cards.map((card) => ({ ...card, place: (card.placeId && names.get(card.placeId)) || "", description: "" }))}
        more={total > CARD_LIMIT ? total : null}
        late={late.length} told={warning && level ? t(`board.told.${level}`, { time: whenText(new Date(warning.created_at), now, timezone, t) }) : null} />
    </>
  );
}
