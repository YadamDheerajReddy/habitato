import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { DeadlineBar } from "@/components/issue/deadline-bar";
import { StatusChip } from "@/components/issue/status-chip";
import { Person } from "@/components/person";
import { Message } from "@/components/states/message";
import { OfflineNotice } from "@/components/states/offline-label";
import { ThemeSwitch } from "@/components/theme-switch";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { COMMUNITY_TYPES, ISSUE_STATUSES, rolesFor } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { readTheme, THEME_COOKIE } from "@/lib/theme";
import { ElevationDemo, LedgerDemo } from "./open-record-demo";
import { ReasonDemo } from "./reason-demo";

export const metadata: Metadata = { title: t("styleguide.title"), robots: { index: false } };

const colours = [
  ["background", "bg-background"],
  ["card", "bg-card"],
  ["foreground", "bg-foreground"],
  ["muted", "bg-muted-foreground"],
  ["border", "bg-border"],
  ["primary", "bg-primary"],
  ["ring", "bg-ring"],
  ["lit", "bg-lit"],
  ["late", "bg-late"],
  ["ok", "bg-ok"],
] as const;
const spacing = ["w-1", "w-2", "w-3", "w-4", "w-6", "w-8", "w-12", "w-18"];

// A fixed moment, so the examples never change.
const now = new Date("2026-12-23T12:00:00+05:30");
const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-4 border-t py-8">
      <h2 className="type-section">{title}</h2>
      {children}
    </section>
  );
}

export default async function StyleguidePage({ searchParams }: PageProps<"/styleguide">) {
  const wake = (await searchParams).wake === "1";
  const theme = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <main className="mx-auto max-w-[1200px] px-4 py-8 md:px-6">
      <header className="flex flex-wrap items-end justify-between gap-6 pb-8">
        <div className="grid gap-2">
          <h1 className="type-title">{t("styleguide.title")}</h1>
          <p className="max-w-[60ch] text-muted-foreground">{t("styleguide.intro")}</p>
        </div>
        <ThemeSwitch initial={theme} />
      </header>

      <Section title={t("styleguide.logo")}>
        <div className="flex flex-wrap items-center gap-6">
          <Logo className="text-4xl" />
          <span className="rounded-lg bg-peacock p-6">
            <Logo on="peacock" className="text-4xl" />
          </span>
          <Logo variant="mark" className="text-4xl" />
          <Logo variant="mark" className="text-2xl" />
          <Logo variant="mark" className="text-[12px]" />
        </div>
      </Section>

      <Section title={t("styleguide.colour")}>
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          {colours.map(([name, swatch]) => (
            <li key={name}>
              <span className={`block h-16 rounded-lg border ${swatch}`} />
              <span className="mt-2 block text-sm">{t(`colour.${name}`)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title={t("styleguide.type")}>
        <p className="type-display">{t("styleguide.largeHeading")}</p>
        <p className="type-title">{t("styleguide.pageTitle")}</p>
        <p className="type-section">{t("styleguide.sectionTitle")}</p>
        <p>{t("styleguide.body")}</p>
        <p className="text-sm text-muted-foreground">{t("styleguide.small")}</p>
        <p className="type-code">SKY-0142</p>
        <p lang="hi">शिकायत दर्ज करें</p>
        <p lang="te">ఫిర్యాదు నమోదు చేయండి</p>
      </Section>

      <Section title={t("styleguide.spacing")}>
        <div className="flex flex-wrap items-end gap-4">
          {spacing.map((width) => (
            <span key={width} className={`h-8 bg-primary ${width}`} />
          ))}
          <span className="size-16 rounded-lg border border-input bg-card" />
          <span className="h-8 w-20 rounded-full border border-input bg-card" />
        </div>
      </Section>

      <Section title={t("styleguide.status")}>
        <div className="flex flex-wrap gap-2">
          {ISSUE_STATUSES.map((status) => (
            <StatusChip key={status} status={status} />
          ))}
          <StatusChip status="overdue" />
        </div>
      </Section>

      <Section title={t("styleguide.elevation")}>
        <ElevationDemo wake={wake} />
      </Section>

      <Section title={t("styleguide.ledger")}>
        <LedgerDemo />
      </Section>

      <Section title={t("styleguide.deadline")}>
        <div className="grid max-w-md gap-6">
          <DeadlineBar label="Ravi" startedAt={minutes(-110)} dueAt={minutes(130)} now={now} />
          <DeadlineBar label="Imran" startedAt={minutes(-280)} dueAt={minutes(-40)} now={now} />
          <DeadlineBar
            label="Farida"
            startedAt={minutes(-600)}
            dueAt={minutes(1500)}
            now={now}
            heldSince={minutes(-60)}
          />
        </div>
      </Section>

      <Section title={t("styleguide.person")}>
        <div className="flex flex-wrap gap-8">
          <Person name="Farida Shaikh" role="staff" communityType="gated_community" />
          <Person name="K. Prakash" role="manager" communityType="hostel" />
          <Person anonymous />
        </div>
      </Section>

      <Section title={t("styleguide.buttons")}>
        <div className="flex flex-wrap items-center gap-2">
          <Button>{t("styleguide.main")}</Button>
          <Button variant="outline">{t("styleguide.secondary")}</Button>
          <Button variant="ghost">{t("styleguide.quiet")}</Button>
          <Button variant="destructive">{t("styleguide.danger")}</Button>
          <Button disabled>{t("styleguide.disabled")}</Button>
          <span className="rounded-lg bg-peacock p-4">
            <Button variant="lit">{t("styleguide.onPeacock")}</Button>
          </span>
        </div>
      </Section>

      <Section title={t("styleguide.forms")}>
        <div className="grid max-w-md gap-2">
          <Label htmlFor="sample">{t("styleguide.fieldTitle")}</Label>
          <Input id="sample" aria-invalid aria-describedby="sample-hint sample-error" defaultValue="Leak" />
          <p id="sample-hint" className="text-sm text-muted-foreground">
            {t("styleguide.fieldHint")}
          </p>
          <p id="sample-error" className="text-sm text-late">
            {t("styleguide.fieldError")}
          </p>
        </div>
      </Section>

      <Section title={t("styleguide.reason")}>
        <ReasonDemo />
      </Section>

      <Section title={t("styleguide.states")}>
        <div className="grid gap-8 md:grid-cols-2">
          <div role="status" aria-label={t("states.loading")} className="grid content-start gap-3">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-6 w-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Message
            className="mx-0 py-0"
            heading="h3"
            title={t("styleguide.emptyTitle")}
            body={t("styleguide.emptyBody")}
          />
          <Message
            className="mx-0 py-0"
            heading="h3"
            title={t("states.errorTitle")}
            body={t("states.errorBody")}
            action={<Button variant="outline">{t("states.tryAgain")}</Button>}
          />
          <OfflineNotice />
        </div>
      </Section>

      <Section title={t("styleguide.shell")}>
        <p className="max-w-[60ch] text-muted-foreground">{t("styleguide.shellIntro")}</p>
        <div className="grid gap-6 sm:grid-cols-2">
          {COMMUNITY_TYPES.map((type) => (
            <div key={type}>
              <h3 className="font-semibold">{t(`communityType.${type}`)}</h3>
              <ul>
                {rolesFor(type).map((role) => (
                  <li key={role}>
                    <Link
                      href={`/styleguide/shell/${type}/${role}`}
                      className="inline-flex min-h-11 items-center text-ring underline"
                    >
                      {t(`role.${type}.${role}`)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>
    </main>
  );
}
