import type { Metadata } from "next";
import { SetupWizard } from "@/features/community/components/setup-wizard";
import { t } from "@/lib/i18n";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: t("setup.title") };

export default async function NewCommunityPage() {
  await requireUser();
  return <SetupWizard />;
}
