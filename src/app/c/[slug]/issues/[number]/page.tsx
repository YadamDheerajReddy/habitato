import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/back-link";
import { DeadlineBar } from "@/components/issue/deadline-bar";
import { StatusChip } from "@/components/issue/status-chip";
import { LiveRefresh } from "@/components/live-refresh";
import { AddPhotos } from "@/features/issues/components/add-photos";
import { Comments } from "@/features/issues/components/comments";
import { Compare } from "@/features/issues/components/compare";
import { IssuePanel } from "@/features/issues/components/issue-panel";
import { RateForm, Stars } from "@/features/issues/components/rate-form";
import { PhotoGrid } from "@/features/issues/components/photo-grid";
import { SupportButton } from "@/features/issues/components/support-button";
import { Timeline } from "@/features/issues/components/timeline";
import { getPlaces } from "@/features/community/queries";
import { actorText, entryText } from "@/features/issues/history";
import { VerifyIssue } from "@/features/ledger/components/verify-issue";
import { getCommunity, getFixMinutes, getIssue, getMoves, getWorkers, listIssues, managesIssues } from "@/features/issues/queries";
import { issueCode } from "@/features/issues/text";
import { actionsFor, isOpen, REOPEN_DAYS, type Hat } from "@/features/issues/work";
import { t } from "@/lib/i18n";
import { SeenIssue } from "@/features/inbox/components/seen";
import { countUnread } from "@/features/inbox/queries";
import { requireMember, requireUser } from "@/lib/session";
import { fullWhen, whenText } from "@/lib/time/when";

type Props = PageProps<"/c/[slug]/issues/[number]">;

const readNumber = (value: string) => (/^[1-9]\d{0,8}$/.test(value) ? Number(value) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, number } = await params;
  const member = await requireMember(slug);
  const wanted = readNumber(number);
  // Only the code: a title in the tab would show a private problem to anyone looking over.
  return { title: wanted ? issueCode((await getCommunity(member.community_id)).prefix, wanted) : t("nav.issues") };
}

export default async function IssuePage({ params }: Props) {
  const { slug, number } = await params;
  const [member, userId] = [await requireMember(slug), await requireUser()];
  const wanted = readNumber(number);
  if (!wanted) notFound();
  const manages = managesIssues(member.role);
  const [community, places, found, others, moves, workers, minutes] = await Promise.all([
    getCommunity(member.community_id), getPlaces(member.community_id), getIssue(member.community_id, wanted, userId), listIssues(member.community_id, { state: "open" }),
    getMoves(), manages ? getWorkers(member.community_id) : [], manages ? getFixMinutes(member.community_id) : null,
  ]);
  if (!found) notFound();
  const { issue, history, photos, owner, isMine, supported, mergedInto, comments, rating, me, appealed } = found;
  const unread = await countUnread(issue.id);
  const now = new Date();
  const code = issueCode(community.prefix, issue.number);
  const open = isOpen(issue.status);
  const held = issue.status === "on_hold";
  const late = open && !held && new Date(issue.resolve_due_at) < now;
  const created = history.findLast((entry) => entry.type === "created");
  const works = manages || issue.assignee_id === userId;
  const hats: Hat[] = [...(isMine ? ["reporter" as const] : []), ...(issue.assignee_id === userId ? ["assignee" as const] : []), ...(manages ? ["manager" as const] : [])];
  // What was said when it reached this point: why it waits, what was done, or what is still wrong.
  const step = history.find((entry) => entry.to === (issue.status === "closed" ? "resolved" : issue.status));
  const reason = ["on_hold", "declined", "resolved", "closed", "reopened"].includes(issue.status) ? step?.note : null;
  const finished = issue.status === "resolved" || issue.status === "closed";
  const before = photos.findLast((photo) => photo.kind === "before") ?? photos.find((photo) => photo.kind === "report");
  const after = photos.findLast((photo) => photo.kind === "after");
  const question = issue.status === "resolved" && isMine ? (step?.actor ? t("work.ask", { name: step.actor }) : t("work.askOffice")) : null;
  const reopenUntil = issue.status === "closed" && isMine && issue.closed_at ? new Date(new Date(issue.closed_at).getTime() + REOPEN_DAYS * 86_400_000) : null;
  const when = (iso: string) => whenText(new Date(iso), now, community.timezone, t);
  const facts = [
    [t("report.where"), places.find((place) => place.id === issue.location_id)?.label],
    [t("report.category"), issue.category?.name],
    [t("report.priority"), t(`priority.${issue.priority}`)],
    [t("issue.reporter"), created && actorText(created, member.type)],
    [t("report.visibility"), t(issue.visibility === "private" ? "report.privateHint" : "report.communityHint")],
  ].filter((fact): fact is [string, string] => !!fact[1]);

  return (
    <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_16rem] lg:grid-cols-[minmax(0,1fr)_20rem]">
      <LiveRefresh everySeconds={300} watch={[
        { table: "issues", filter: `id=eq.${issue.id}` }, { table: "issue_events", filter: `issue_id=eq.${issue.id}` }, { table: "comments", filter: `issue_id=eq.${issue.id}` },
      ]} />
      <SeenIssue issue={issue.id} unread={unread} />
      <article className="grid min-w-0 content-start gap-8">
        <header className="grid justify-items-start gap-2">
          <BackLink href={`/c/${slug}/issues`}>{t("nav.issues")}</BackLink>
          <p className="type-code text-muted-foreground">{code}</p>
          <h1 className="type-title max-w-full break-words">{issue.title}</h1>
        </header>
        <IssuePanel late={late} question={question} tools={{ type: member.type, zone: community.timezone, workers, minutes }}
          issue={{
            id: issue.id, number: issue.number, code, title: issue.title, status: issue.status, priority: issue.priority, category: issue.category_id, categoryName: issue.category?.name ?? "",
            assignee: issue.assignee_id, assigneeName: owner, startedAt: issue.sla_started_at,
            actions: actionsFor({ status: issue.status, assignee: issue.assignee_id, closedAt: issue.closed_at, appealed }, hats, moves, now),
          }}>
          {open ? (
            <div className="grid gap-3">
              <DeadlineBar label={owner ? t("issue.has", { name: owner }) : t("issue.nobody")} startedAt={new Date(issue.sla_started_at)} dueAt={new Date(issue.resolve_due_at)}
                now={now} heldSince={issue.on_hold_since ? new Date(issue.on_hold_since) : null} />
              <p className="text-sm text-muted-foreground">
                {!issue.acknowledged_at && !held && new Date(issue.ack_due_at) > now ? t("report.reply", { time: when(issue.ack_due_at) }) : held ? t("issue.paused") : t("issue.due", { time: when(issue.resolve_due_at) })}
              </p>
            </div>
          ) : (
            <p className="font-semibold">{t(`history.status.${issue.status}`)}{owner && ["resolved", "closed"].includes(issue.status) ? `. ${t("issue.had", { name: owner })}` : ""}</p>
          )}
          {reason && <blockquote className="border-l-4 border-border pl-4 break-words whitespace-pre-wrap">{reason}</blockquote>}
          {mergedInto && <Link href={`/c/${slug}/issues/${mergedInto}`} className="justify-self-start font-semibold text-ring underline underline-offset-4">{t("issue.mergedInto", { code: issueCode(community.prefix, mergedInto) })}</Link>}
          {finished && before && after && <Compare before={before} after={after} />}
          {reopenUntil && reopenUntil > now && <p className="text-sm text-muted-foreground">{t("work.reopenUntil", { time: when(reopenUntil.toISOString()) })}</p>}
          {rating && <div className="grid gap-1"><Stars rating={rating.rating} />{rating.feedback && <p className="break-words">{rating.feedback}</p>}</div>}
        </IssuePanel>
        {issue.status === "closed" && isMine && !rating && <RateForm issue={issue.id} />}
        {issue.description && <p className="break-words whitespace-pre-wrap">{issue.description}</p>}
        {(photos.length > 0 || (open && (isMine || works))) && (
          <section className="grid gap-3" aria-labelledby="photos">
            <h2 id="photos" className="type-section">{t("issue.photos")}</h2>
            {photos.length > 0 && <PhotoGrid photos={photos} />}
            {open && (isMine || works) && photos.length < 10 && <AddPhotos issue={issue.id} kind={!works || issue.status === "in_progress" || held ? "comment" : "before"} />}
          </section>
        )}
        {issue.visibility === "community" && open && !isMine
          ? <SupportButton issue={issue.id} supported={supported} count={issue.supporter_count} />
          : issue.supporter_count > 0 && <p>{t(issue.supporter_count === 1 ? "issues.oneMore" : "issues.more", { n: issue.supporter_count })}</p>}
        <section className="grid gap-3" aria-labelledby="facts">
          <h2 id="facts" className="type-section">{t("issue.details")}</h2>
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {facts.map(([name, value]) => <div key={name}><dt className="text-sm text-muted-foreground">{name}</dt><dd className="break-words">{value}</dd></div>)}
          </dl>
        </section>
        <section className="grid gap-4" aria-labelledby="comments">
          <h2 id="comments" className="type-section">{t("comments.title")}</h2>
          <Comments issue={issue.id} hidden={isMine && issue.is_anonymous} me={isMine && issue.is_anonymous ? t("person.reporter") : me}
            mayNote={!isMine && ["staff", "manager", "committee", "admin"].includes(member.role)}
            comments={comments.map(({ id, author, reporter, body, internal, at }) => ({
              id, body, internal, author: author ?? t(reporter ? "person.reporter" : "comments.gone"), time: { iso: at, short: when(at), full: fullWhen(new Date(at), community.timezone) },
            }))} />
        </section>
        <section className="grid gap-4" aria-labelledby="history">
          <VerifyIssue issue={issue.id} code={code} lines={Object.fromEntries(history.map((entry) => [entry.seq, entryText(entry)]))}>
            <h2 id="history" className="type-section">{t("issue.history")}</h2>
          </VerifyIssue>
          <Timeline entries={history} type={member.type} zone={community.timezone} now={now} />
        </section>
      </article>
      <aside aria-labelledby="others" className="hidden content-start gap-3 md:grid">
        <h2 id="others" className="type-section">{t("issue.others")}</h2>
        <ul className="divide-y rounded-md border bg-card">
          {others.issues.map((item) => (
            <li key={item.id}>
              <Link href={`/c/${slug}/issues/${item.number}`} aria-current={item.id === issue.id ? "page" : undefined} className="grid justify-items-start gap-1 px-4 py-3 hover:bg-subtle aria-[current=page]:bg-subtle">
                <span className="type-code text-muted-foreground">{issueCode(community.prefix, item.number)}</span>
                <span className="max-w-full font-semibold break-words">{item.title}</span>
                <StatusChip status={item.late ? "overdue" : item.status} />
              </Link>
            </li>
          ))}
          {others.issues.length === 0 && <li className="px-4 py-3 text-muted-foreground">{t("issue.noOthers")}</li>}
        </ul>
      </aside>
    </div>
  );
}
