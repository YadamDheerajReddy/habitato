import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { cn } from "cn";
import { StatusChip } from "@/components/issue/status-chip";
import { Button } from "@/components/ui/button";
import { getPlaces } from "@/features/community/queries";
import { getCommunity } from "@/features/issues/queries";
import { issueCode } from "@/features/issues/text";
import { getTransparency } from "@/features/pulse/queries";
import { FINGERPRINTS_URL, PERIODS, periodSchema } from "@/features/pulse/schema";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";
import { deadlineState, deadlineText, durationText } from "@/lib/time/deadline";

export const metadata: Metadata = { title: t("nav.transparency") };

/** A calendar date, not a moment, so no time zone may move it. */
const day = (date: string) => new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

/** Opens with a sentence, not a chart. Every number says which days and how many issues it covers. Staff are never ranked. */
export default async function TransparencyPage({ params, searchParams }: PageProps<"/c/[slug]/transparency">) {
  const { slug } = await params;
  const member = await requireMember(slug);
  const days = periodSchema.parse((await searchParams).days);
  const [community, places, { metrics, trends, anchor }] = await Promise.all([getCommunity(member.community_id), getPlaces(member.community_id), getTransparency(member.community_id, days)]);
  const now = new Date();
  const names = new Map(places.map((place) => [place.id, place.label]));
  const { fixed, answered, rating } = metrics;
  const issues = (n: number) => t(n === 1 ? "transparency.oneIssue" : "transparency.issues", { n });
  const numbers = [
    [t("transparency.median"), metrics.median_fix_minutes === null ? null : durationText(metrics.median_fix_minutes, t), t("transparency.ofFixed", { issues: issues(metrics.fixed_count) })],
    [t("transparency.replied"), answered.of === 0 ? null : t("transparency.share", { n: answered.on_time, of: answered.of }), t("transparency.ofDue", { issues: issues(answered.of) })],
    [t("transparency.reopened"), metrics.reported === 0 ? null : t("transparency.share", { n: metrics.reopened, of: metrics.reported }), t("transparency.ofReported", { issues: issues(metrics.reported) })],
    [t("transparency.rating"), rating.average === null ? null : t("transparency.outOf5", { n: rating.average }), t(rating.of === 1 ? "transparency.oneRating" : "transparency.ratings", { n: rating.of })],
  ] as const;

  return (
    <div className="grid gap-10">
      <header className="grid gap-4">
        <h1 className="type-title">{t("nav.transparency")}</h1>
        <p className="max-w-[40ch] font-heading text-2xl leading-snug font-semibold text-balance">
          {fixed.of === 0 ? t("transparency.nothingDue", { days }) : t(fixed.of === 1 ? "transparency.sentenceOne" : "transparency.sentence", { days, n: fixed.on_time, of: fixed.of })}
        </p>
        <nav aria-label={t("transparency.period")} className="flex flex-wrap gap-2">
          {PERIODS.map((period) => (
            <Button key={period} asChild variant="outline" className="aria-[current=page]:border-primary aria-[current=page]:bg-subtle">
              <Link href={`/c/${slug}/transparency?days=${period}`} aria-current={period === days ? "page" : undefined}>{t("transparency.days", { n: period })}</Link>
            </Button>
          ))}
        </nav>
        <p className="text-sm text-muted-foreground">{t("transparency.counted", { days })}</p>
      </header>

      <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {numbers.map(([name, value, note]) => (
          <div key={name} className="grid content-start gap-1 border-t pt-3">
            <dt className="text-sm text-muted-foreground">{name}</dt>
            <dd className="type-section">{value ?? t("transparency.none")}</dd>
            {value && <dd className="text-sm text-muted-foreground">{note}</dd>}
          </div>
        ))}
      </dl>

      <div className="grid gap-10 lg:grid-cols-2">
        <section aria-labelledby="weeks" className="grid content-start gap-3">
          <h2 id="weeks" className="type-section">{t("transparency.byWeek")}</h2>
          <p className="text-sm text-muted-foreground">{t("transparency.byWeekBody", { days })}</p>
          <table className="w-full text-left">
            <thead className="sr-only"><tr><th scope="col">{t("transparency.week")}</th><th scope="col">{t("transparency.onTime")}</th></tr></thead>
            <tbody>
              {trends.weeks.map((week) => (
                <tr key={week.start} className="border-b last:border-0">
                  <th scope="row" className="w-20 py-2 pr-3 text-sm font-normal whitespace-nowrap text-muted-foreground">{day(week.start)}</th>
                  <td className="py-2">
                    <span className="flex items-center gap-3">
                      <span aria-hidden="true" className="h-3 min-w-0 flex-1 rounded-sm bg-subtle">
                        {week.on_time > 0 && <span className="block h-full rounded-sm bg-primary" style={{ width: `${(week.on_time / week.of) * 100}%` }} />}
                      </span>
                      <span className={cn("w-20 shrink-0 text-right text-sm tabular-nums", week.of === 0 && "text-muted-foreground")}>{week.of === 0 ? t("transparency.noneDue") : t("transparency.share", { n: week.on_time, of: week.of })}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section aria-labelledby="kinds" className="grid content-start gap-3">
          <h2 id="kinds" className="type-section">{t("transparency.byCategory")}</h2>
          <p className="text-sm text-muted-foreground">{t("transparency.byCategoryBody", { days })}</p>
          {trends.categories.length === 0 ? <p>{t("transparency.nothingFixed", { days })}</p> : (
            <table className="w-full text-left">
              <thead className="text-sm text-muted-foreground"><tr>{(["category", "time", "count"] as const).map((head) => <th key={head} scope="col" className="border-b py-2 pr-3 font-semibold last:pr-0 last:text-right">{t(`transparency.${head}`)}</th>)}</tr></thead>
              <tbody className="divide-y tabular-nums">
                {trends.categories.map((kind) => (
                  <tr key={kind.name}><th scope="row" className="py-2 pr-3 font-normal">{kind.name}</th><td className="py-2 pr-3 font-semibold">{durationText(kind.median_minutes, t)}</td><td className="py-2 text-right">{kind.of}</td></tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section aria-labelledby="late" className="grid gap-3">
        <h2 id="late" className="type-section">{trends.overdue_total === 0 ? t("transparency.noneLate") : t("transparency.late", { n: trends.overdue_total })}</h2>
        {trends.overdue.length > 0 && (
          <ul className="divide-y rounded-md border bg-card">
            {trends.overdue.map((issue) => {
              const due = new Date(issue.due_at);
              return (
                <li key={issue.number}>
                  <Link href={`/c/${slug}/issues/${issue.number}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 hover:bg-subtle">
                    <span className="min-w-0">
                      <span className="type-code block text-muted-foreground">{issueCode(community.prefix, issue.number)}</span>
                      <span className="block font-semibold break-words">{issue.title}</span>
                      <span className="block text-sm text-muted-foreground">{issue.location_id && names.get(issue.location_id)}</span>
                    </span>
                    <span className="grid gap-1 text-sm sm:justify-items-end">
                      <StatusChip status="overdue" />
                      <span className="font-semibold text-late">{deadlineText(deadlineState({ startedAt: due, dueAt: due, now }), t)}</span>
                      {issue.far_past && <span>{t("transparency.farPast")}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {trends.overdue_private > 0 && <p className="text-sm text-muted-foreground">{t(trends.overdue_private === 1 ? "transparency.onePrivate" : "transparency.private", { n: trends.overdue_private })}</p>}
      </section>

      <section aria-labelledby="fingerprint" className="grid justify-items-start gap-3">
        <h2 id="fingerprint" className="type-section">{t("transparency.fingerprint")}</h2>
        <p className="max-w-[65ch]">{t("transparency.fingerprintBody")}</p>
        {anchor ? (
          <>
            <p className="text-sm text-muted-foreground">{t("transparency.fingerprintDay", { date: day(anchor.as_of), n: anchor.event_count })}</p>
            <p className="type-code max-w-full rounded-md border bg-card px-4 py-3 break-all select-all">{anchor.root_hash}</p>
            <Button asChild variant="outline"><a href={FINGERPRINTS_URL} target="_blank" rel="noreferrer"><ExternalLink aria-hidden="true" />{t("transparency.compare")}</a></Button>
          </>
        ) : <p className="text-muted-foreground">{t("transparency.noFingerprint")}</p>}
      </section>
    </div>
  );
}
