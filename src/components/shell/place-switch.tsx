import Link from "next/link";
import { ChevronDownIcon } from "lucide-react";
import type { MemberRole } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { startPath } from "@/lib/paths";

export type OtherPlace = { name: string; slug: string; role: MemberRole };

/** The community's name. With more than one community, it opens a list to switch. */
export function PlaceSwitch({ name, others }: { name: string; others: OtherPlace[] }) {
  if (others.length === 0) return <span className="min-w-0 flex-1 truncate font-semibold">{name}</span>;
  return (
    <details className="relative min-w-0 flex-1">
      <summary className="flex min-h-11 w-fit max-w-full cursor-pointer list-none items-center gap-1 rounded-md px-1 font-semibold [&::-webkit-details-marker]:hidden">
        <span className="truncate">{name}</span>
        <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0" />
        <span className="sr-only">{t("me.switch")}</span>
      </summary>
      <ul className="absolute top-full left-0 z-30 mt-1 w-72 max-w-[80vw] rounded-md border bg-popover p-1 shadow-lg">
        {others.map((place) => (
          <li key={place.slug}>
            <Link href={startPath(place.slug, place.role)} className="flex min-h-11 items-center rounded-md px-3 hover:bg-subtle">{place.name}</Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
