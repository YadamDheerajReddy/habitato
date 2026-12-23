import Link from "next/link";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

/** The same words whether the issue is hidden or never existed. */
export default function IssueNotFound() {
  return <Message heading="h1" title={t("issue.notFound")} action={<Button asChild variant="outline"><Link href="/">{t("states.goHome")}</Link></Button>} />;
}
