import type { Metadata } from "next";
import { z } from "zod";
import { LiveRefresh } from "@/components/live-refresh";
import { getCategories, getPlaces } from "@/features/community/queries";
import { PeopleScreen } from "@/features/members/components/people-screen";
import { getPeople, today } from "@/features/members/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

export const metadata: Metadata = { title: t("nav.people") };

export default async function PeoplePage({ params, searchParams }: PageProps<"/c/[slug]/settings/people">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "manager", "admin");
  const [{ members, invites }, places, categories] = await Promise.all([
    getPeople(viewer.community_id), getPlaces(viewer.community_id), getCategories(viewer.community_id),
  ]);
  const member = z.uuid().optional().catch(undefined).parse((await searchParams).member);
  return (
    <>
      <LiveRefresh watch={[{ table: "memberships", filter: `community_id=eq.${viewer.community_id}` }]} everySeconds={60} />
      {/* The command box can open one person. The address holds an id, never a name. */}
      <PeopleScreen
        key={member}
        openMember={member}
        community={{ id: viewer.community_id, name: viewer.name, slug, type: viewer.type }}
        viewer={{ role: viewer.role, memberId: viewer.member_id }}
        members={members}
        invites={invites}
        blocks={places.filter((place) => place.kind === "block").map(({ id, name }) => ({ id, name }))}
        units={places.filter((place) => place.kind === "unit").map(({ id, name, floor, block }) => ({ id, name, floor, block: block ?? "" }))}
        work={categories.filter((category) => !category.is_sensitive).map(({ id, name }) => ({ id, name }))}
        today={today()}
      />
    </>
  );
}
