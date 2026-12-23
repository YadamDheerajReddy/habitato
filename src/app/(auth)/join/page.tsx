import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { z } from "zod";
import { Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cleanCode, showCode } from "@/features/members/codes";
import { JoinPanel } from "@/features/members/components/join-panel";
import { previewSchema } from "@/features/members/schema";
import { t } from "@/lib/i18n";
import { requireUser } from "@/lib/session";
import { createClient } from "@/lib/supabase/server";

// An invite link is personal, so its address never travels to another site.
export const metadata: Metadata = { title: t("join.title"), referrer: "no-referrer", robots: { index: false } };

export default async function JoinPage({ searchParams }: PageProps<"/join">) {
  await requireUser();
  const raw = z.string().catch("").parse((await searchParams).code);
  const code = cleanCode(raw);
  let problem = raw && !code ? t("errors.INVALID_CODE") : undefined;

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("preview_invite", { p_code: code });
    const answer = previewSchema.safeParse(data);
    if (error || !answer.success) problem = t("errors.FAILED");
    else if (answer.data.ok) return <JoinPanel code={code} invite={answer.data} />;
    else if (answer.data.code === "ALREADY_MEMBER") redirect(`/access/${answer.data.slug}`);
    else problem = t(`errors.${answer.data.code}`);
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="type-title">{t("join.title")}</h1>
        <p className="text-muted-foreground">{t("join.intro")}</p>
      </div>
      <FormError>{problem}</FormError>
      <Form action="/join" className="grid gap-4">
        <Field label={t("join.code")} hint={t("join.codeHint")}>
          {(control) => (
            <Input {...control} name="code" required defaultValue={showCode(code)} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} className="font-mono uppercase" />
          )}
        </Field>
        <Button type="submit" size="lg">{t("join.check")}</Button>
      </Form>
      <p className="text-sm text-muted-foreground">
        {t("join.none")} <Link href="/new" className="inline-flex min-h-11 items-center font-semibold text-ring underline underline-offset-4">{t("start.new")}</Link>
      </p>
    </div>
  );
}
