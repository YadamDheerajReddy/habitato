import type { Metadata } from "next";
import { z } from "zod";
import { SafeDeskEditor } from "@/features/community/components/safe-desk-editor";
import { SettingsNav } from "@/features/community/components/settings-nav";
import { getTeam } from "@/features/community/queries";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: t("settings.safeDesk") };

export default async function SafeDeskPage({ params }: PageProps<"/c/[slug]/settings/safe-desk">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "admin");
  const supabase = await createClient();
  const [team, { data, error }] = await Promise.all([
    getTeam(viewer.community_id),
    supabase.from("communities").select("safe_contacts").eq("id", viewer.community_id).single(),
  ]);
  if (error) throw new Error("Could not read the contacts");
  const contacts = z.array(z.object({ name: z.string(), phone: z.string().catch("") })).catch([]).parse(data.safe_contacts);
  return (
    <>
      <SettingsNav slug={slug} />
      <SafeDeskEditor community={viewer.community_id} type={viewer.type} contacts={contacts}
        team={team.filter((person) => person.role !== "staff" && person.role !== "guard").map(({ memberId, name, role, handler }) => ({ id: memberId, name, role, handler }))} />
    </>
  );
}
