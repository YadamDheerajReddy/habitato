"use client";

import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import { Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/browser";
import { signInSchema, signUpSchema } from "../schema";

const callback = (next: string) => `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}`;

/** Our own words for the refusals people can do something about. Never says whether an email has an account. */
function problem(code: string | undefined) {
  if (code === "invalid_credentials") return t("login.wrong");
  if (code === "weak_password") return t("login.passwordWeak");
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return t("errors.RATE_LIMITED");
  return t("errors.FAILED");
}

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<"signIn" | "signUp">("signIn");
  const [error, setError] = useState<string>();
  const [unconfirmed, setUnconfirmed] = useState<{ email: string; justSent: boolean }>();
  const [leaving, setLeaving] = useState(false);

  async function google() {
    setError(undefined);
    setLeaving(true);
    const { error } = await createClient().auth.signInWithOAuth({ provider: "google", options: { redirectTo: callback(next) } });
    if (error) {
      setLeaving(false);
      setError(t("errors.FAILED"));
    }
  }

  if (unconfirmed) return <ConfirmEmail {...unconfirmed} next={next} onBack={() => setUnconfirmed(undefined)} />;

  return (
    <div className="grid gap-6">
      <Button size="lg" onClick={google} disabled={leaving}>
        <GoogleMark />
        {t("login.google")}
      </Button>
      <p className="flex items-center gap-3 text-sm text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
        {t("login.or")}
      </p>
      {mode === "signIn" ? (
        <SignIn key="in" next={next} onError={setError} onUnconfirmed={(email) => setUnconfirmed({ email, justSent: false })} />
      ) : (
        <SignUp key="up" next={next} onError={setError} onSent={(email) => setUnconfirmed({ email, justSent: true })} />
      )}
      <FormError>{error}</FormError>
      <p>
        {t(mode === "signIn" ? "login.noAccount" : "login.haveAccount")}{" "}
        <button
          type="button"
          className="min-h-11 px-1 font-semibold text-ring underline underline-offset-4"
          onClick={() => {
            setError(undefined);
            setMode(mode === "signIn" ? "signUp" : "signIn");
          }}
        >
          {t(mode === "signIn" ? "login.create" : "login.signIn")}
        </button>
      </p>
    </div>
  );
}

function SignIn({ next, onError, onUnconfirmed }: { next: string; onError: (text?: string) => void; onUnconfirmed: (email: string) => void }) {
  const { register, handleSubmit, formState } = useForm<z.infer<typeof signInSchema>>({ resolver: zodResolver(signInSchema) });
  const submit = handleSubmit(async (values) => {
    onError(undefined);
    const { error } = await createClient().auth.signInWithPassword(values);
    if (error?.code === "email_not_confirmed") return onUnconfirmed(values.email);
    if (error) return onError(problem(error.code));
    window.location.assign(next);
    await new Promise(() => {}); // Keeps the button busy until the next page arrives.
  });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label={t("login.email")} error={formState.errors.email?.message}>
        {(control) => <Input type="email" autoComplete="email" {...control} {...register("email")} />}
      </Field>
      <Field label={t("login.password")} error={formState.errors.password?.message}>
        {(control) => <Input type="password" autoComplete="current-password" {...control} {...register("password")} />}
      </Field>
      <Button type="submit" variant="outline" disabled={formState.isSubmitting}>
        {t(formState.isSubmitting ? "login.signingIn" : "login.signIn")}
      </Button>
    </form>
  );
}

function SignUp({ next, onError, onSent }: { next: string; onError: (text?: string) => void; onSent: (email: string) => void }) {
  const { register, handleSubmit, formState } = useForm<z.infer<typeof signUpSchema>>({ resolver: zodResolver(signUpSchema) });
  const submit = handleSubmit(async ({ name, email, password }) => {
    onError(undefined);
    const { data, error } = await createClient().auth.signUp({
      email,
      password,
      options: { data: { full_name: name }, emailRedirectTo: callback(next) },
    });
    if (error) return onError(problem(error.code));
    if (!data.session) return onSent(email);
    window.location.assign(next);
    await new Promise(() => {});
  });
  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label={t("login.name")} hint={t("login.nameHint")} error={formState.errors.name?.message}>
        {(control) => <Input autoComplete="name" {...control} {...register("name")} />}
      </Field>
      <Field label={t("login.email")} error={formState.errors.email?.message}>
        {(control) => <Input type="email" autoComplete="email" {...control} {...register("email")} />}
      </Field>
      <Field label={t("login.password")} hint={t("login.passwordHint")} error={formState.errors.password?.message}>
        {(control) => <Input type="password" autoComplete="new-password" {...control} {...register("password")} />}
      </Field>
      <Button type="submit" variant="outline" disabled={formState.isSubmitting}>
        {t(formState.isSubmitting ? "login.creating" : "login.create")}
      </Button>
    </form>
  );
}

const WAIT = 60;

function ConfirmEmail({ email, justSent, next, onBack }: { email: string; justSent: boolean; next: string; onBack: () => void }) {
  const [left, setLeft] = useState(justSent ? WAIT : 0);
  const [sent, setSent] = useState(justSent);
  const [error, setError] = useState<string>();
  useEffect(() => {
    if (left === 0) return;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  async function resend() {
    setError(undefined);
    setLeft(WAIT);
    const { error } = await createClient().auth.resend({ type: "signup", email, options: { emailRedirectTo: callback(next) } });
    if (error) setError(problem(error.code));
    else setSent(true);
  }

  return (
    <div className="grid justify-items-start gap-4">
      <h2 className="type-section">{t("login.confirmTitle")}</h2>
      <p role="status">{t(sent ? "login.confirmSent" : "login.confirmNeeded", { email })}</p>
      <FormError>{error}</FormError>
      <Button onClick={resend} disabled={left > 0}>
        {left > 0 ? t("login.resendIn", { n: left }) : t("login.resend")}
      </Button>
      <Button variant="ghost" onClick={onBack}>{t("login.back")}</Button>
    </div>
  );
}

/** Drawn in one colour, so it reads on the button in both themes. */
function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className="size-5" fill="currentColor">
      <path d="M12.2 10.2v3.9h5.5c-.3 1.4-1.7 4.1-5.5 4.1a6.2 6.2 0 0 1 0-12.4c1.9 0 3.2.8 3.9 1.5l2.7-2.6A9.6 9.6 0 0 0 12.2 2a10 10 0 1 0 0 20c5.800 0 9.600-4.100 9.600-9.800 0-.700-.100-1.300-.200-2z" />
    </svg>
  );
}
