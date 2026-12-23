import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FormError } from "@/components/form/field";
import { LoginForm } from "@/features/auth/components/login-form";
import { t } from "@/lib/i18n";
import { insidePath } from "@/lib/paths";
import { getUserId } from "@/lib/session";

export const metadata: Metadata = { title: t("login.title") };

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const params = await searchParams;
  const next = insidePath(params.next) ?? "/start";
  if (await getUserId()) redirect(next);
  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="type-title">{t("login.title")}</h1>
        <p className="text-muted-foreground">
          {t(next.startsWith("/join") ? "login.introJoin" : next.startsWith("/q/") ? "login.introQr" : "login.intro")}
        </p>
      </div>
      {params.problem === "link" && <FormError>{t("login.badLink")}</FormError>}
      <LoginForm next={next} />
    </div>
  );
}
