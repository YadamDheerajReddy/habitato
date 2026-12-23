import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

/** Holding page. The real landing page (S-01) is built in Phase 10. */
export default function LandingPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[1200px] flex-col items-start justify-center gap-8 px-4 py-12 md:px-6">
      <Logo animate className="text-3xl" />
      <h1 className="type-display max-w-[14ch]">{t("app.tagline")}</h1>
      <p className="max-w-[56ch] text-lg text-muted-foreground">{t("app.description")}</p>
      <p>{t("app.building")}</p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg"><Link href="/new">{t("start.new")}</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/start">{t("login.title")}</Link></Button>
      </div>
    </main>
  );
}
