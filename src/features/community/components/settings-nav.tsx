"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { t } from "@/lib/i18n";

const sections = [["", "places"], ["/categories", "categories"], ["/deadlines", "deadlines"], ["/people", "people"], ["/safe-desk", "safeDesk"]] as const;

export function SettingsNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const base = `/c/${slug}/settings`;
  return (
    <div className="mb-6 grid gap-3">
      <h1 className="type-title">{t("nav.settings")}</h1>
      <nav aria-label={t("nav.settings")} className="-mx-4 overflow-x-auto border-b px-4">
        <ul className="flex gap-1">
          {sections.map(([path, key]) => (
            <li key={key}>
              <Link href={base + path} aria-current={pathname === base + path ? "page" : undefined}
                className="flex min-h-11 items-center border-b-2 border-transparent px-3 whitespace-nowrap text-muted-foreground hover:text-foreground aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground">
                {t(`settings.${key}`)}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
