import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { NAV_PATHS, type NavKey } from "@/components/shell/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { COMMUNITY_TYPES, rolesFor } from "@/lib/domain";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: t("styleguide.shell"), robots: { index: false } };

/** A stand-in for /c/[slug], so the shell can be checked before any real page exists. */
export default async function ShellPreview({
  params,
}: PageProps<"/styleguide/shell/[type]/[role]/[[...page]]">) {
  const { type: rawType, role: rawRole, page = [] } = await params;
  const type = COMMUNITY_TYPES.find((item) => item === rawType);
  const role = type && rolesFor(type).find((item) => item === rawRole);
  const path = page.length ? `/${page.join("/")}` : "";
  const paths: Record<NavKey, string> = { ...NAV_PATHS, me: "/me" };
  const current = (Object.keys(paths) as NavKey[]).find((key) => paths[key] === path);
  if (!type || !role || !current) notFound();

  const base = `/styleguide/shell/${type}/${role}`;
  return (
    <AppShell
      communityName={type === "hostel" ? "Aravalli Hostel" : "Skyline Meadows"}
      base={base}
      meHref={`${base}/me`}
      viewer={{ type, role, handler: role === "committee", livesHere: role !== "staff" && role !== "guard" }}
    >
      <h1 className="type-title">{t(`nav.${current}`)}</h1>
      <p className="mt-2 text-muted-foreground">{t("styleguide.shellBody")}</p>
      <Link href="/styleguide" className="mt-4 inline-flex min-h-11 items-center text-ring underline">
        {t("styleguide.shellBack")}
      </Link>
    </AppShell>
  );
}
