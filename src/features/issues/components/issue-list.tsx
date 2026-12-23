import Link from "next/link";
import { ChevronRight, Lock, Users } from "lucide-react";
import { StatusChip } from "@/components/issue/status-chip";
import { Button } from "@/components/ui/button";
import type { Category } from "@/features/community/queries";
import { CategoryIcon } from "@/features/community/icons";
import type { Place } from "@/features/community/places";
import { t } from "@/lib/i18n";
import type { ListedIssue } from "../queries";
import { issueCode } from "../text";

type Props = { issues: ListedIssue[]; next: string | null; slug: string; prefix: string; categories: Category[]; places: Place[]; nextHref: (after: string) => string };

/** Code, title, place, status and how many people it affects. The whole row is a link. */
export function IssueList({ issues, next, slug, prefix, categories, places, nextHref }: Props) {
  const icons = new Map(categories.map((category) => [category.id, category.icon]));
  const names = new Map(places.map((place) => [place.id, place.label]));
  return (
    <div className="grid gap-4">
      <ul className="divide-y rounded-md border bg-card">
        {issues.map((issue) => (
          <li key={issue.id}>
            <Link href={`/c/${slug}/issues/${issue.number}`} className="flex items-start gap-3 px-4 py-3 hover:bg-subtle sm:items-center">
              <CategoryIcon name={icons.get(issue.category_id) ?? ""} className="mt-1 size-5 shrink-0 text-muted-foreground sm:mt-0" />
              <span className="min-w-0 flex-1">
                <span className="type-code block text-muted-foreground">{issueCode(prefix, issue.number)}</span>
                <span className="block font-semibold break-words">{issue.title}</span>
                <span className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span>{names.get(issue.location_id)}</span>
                  {issue.supporter_count > 0 && <span className="flex items-center gap-1"><Users aria-hidden="true" className="size-4" />{t(issue.supporter_count === 1 ? "issues.oneMore" : "issues.more", { n: issue.supporter_count })}</span>}
                  {issue.visibility === "private" && <span className="flex items-center gap-1"><Lock aria-hidden="true" className="size-4" />{t("issues.private")}</span>}
                </span>
                <StatusChip status={issue.late ? "overdue" : issue.status} className="mt-2 sm:hidden" />
              </span>
              <StatusChip status={issue.late ? "overdue" : issue.status} className="hidden sm:inline-flex" />
              <ChevronRight aria-hidden="true" className="mt-1 size-5 shrink-0 text-muted-foreground sm:mt-0" />
            </Link>
          </li>
        ))}
      </ul>
      {next && <Button asChild variant="outline" className="justify-self-start"><Link href={nextHref(next)}>{t("issues.older")}</Link></Button>}
    </div>
  );
}
