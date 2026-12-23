import type { Metadata } from "next";
import { DeadlinesEditor } from "@/features/community/components/deadlines-editor";
import { SettingsNav } from "@/features/community/components/settings-nav";
import { PRIORITIES } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: t("settings.deadlines") };

export default async function DeadlinesPage({ params }: PageProps<"/c/[slug]/settings/deadlines">) {
  const { slug } = await params;
  const viewer = await requireMember(slug, "admin");
  const supabase = await createClient();
  const { data, error } = await supabase.from("sla_policies").select("priority, ack_minutes, resolve_minutes").eq("community_id", viewer.community_id);
  if (error) throw new Error("Could not read the deadlines");
  const rows = PRIORITIES.flatMap((priority) => data.filter((row) => row.priority === priority)).map((row) => ({ priority: row.priority, reply: row.ack_minutes, fix: row.resolve_minutes }));
  return (
    <>
      <SettingsNav slug={slug} />
      <DeadlinesEditor community={viewer.community_id} rows={rows} />
    </>
  );
}
