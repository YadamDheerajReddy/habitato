import type { Metadata } from "next";
import Link from "next/link";
import { LiveRefresh } from "@/components/live-refresh";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { NoticeList } from "@/features/inbox/components/notice-list";
import { getInbox } from "@/features/inbox/queries";
import { pageSchema } from "@/features/inbox/schema";
import { getCommunity } from "@/features/issues/queries";
import { t } from "@/lib/i18n";
import { requireMember, requireUser } from "@/lib/session";
import { fullWhen, whenText } from "@/lib/time/when";

export const metadata: Metadata = { title: t("nav.inbox") };

export default async function InboxPage({ params, searchParams }: PageProps<"/c/[slug]/inbox">) {
  const { slug } = await params;
  const [member, userId] = await Promise.all([requireMember(slug), requireUser()]);
  const { after } = pageSchema.parse(await searchParams);
  const now = new Date();
  const [{ timezone }, { notices, next }] = await Promise.all([getCommunity(member.community_id), getInbox(after)]);
  const base = `/c/${slug}/inbox`;
  return (
    <div className="grid max-w-2xl gap-6">
      <LiveRefresh everySeconds={300} watch={[{ table: "notifications", filter: `user_id=eq.${userId}` }]} />
      <h1 className="type-title">{t("nav.inbox")}</h1>
      {notices.length > 0 ? (
        <NoticeList until={now.toISOString()} rows={notices.map((notice) => ({ ...notice, when: whenText(new Date(notice.at), now, timezone, t), full: fullWhen(new Date(notice.at), timezone) }))} />
      ) : (
        <Message title={t(after ? "inbox.end" : "inbox.none")} body={after ? undefined : t("inbox.noneBody")} className="mx-0" />
      )}
      {(next || after) && (
        <div className="flex flex-wrap gap-2">
          {next && <Button asChild variant="outline"><Link href={`${base}?after=${encodeURIComponent(next)}`}>{t("inbox.older")}</Link></Button>}
          {after && <Button asChild variant="ghost"><Link href={base}>{t("inbox.newest")}</Link></Button>}
        </div>
      )}
    </div>
  );
}
