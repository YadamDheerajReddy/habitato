"use client";

import { useId, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n";

export type ReasonKind = "decline" | "hold" | "resolve" | "reopen";

export const REASON_MAX = 1000;
const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, t("reason.required"))
    .max(REASON_MAX, t("reason.tooLong", { max: REASON_MAX })),
});

const holdReasons = ["part", "noOne", "specialist", "approval"] as const;

type ReasonDialogProps = {
  kind: ReasonKind;
  trigger: ReactNode;
  /** Resolve to false to keep the dialog open, with the person's text still in it. */
  onConfirm: (reason: string) => Promise<boolean>;
};

export function ReasonDialog({ kind, trigger, onConfirm }: ReasonDialogProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const {
    register,
    handleSubmit,
    setValue,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(reasonSchema), defaultValues: { reason: "" } });

  const submit = handleSubmit(async ({ reason }) => {
    const ok = await onConfirm(reason).catch(() => false);
    if (!ok) return setError("reason", { message: t("reason.failed") });
    setOpen(false);
    reset();
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle className="pr-0">{t(`reason.${kind}.title`)}</DialogTitle>
          <DialogDescription className="text-base">{t("reason.readers")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          {kind === "hold" && (
            <div role="group" aria-label={t("reason.hold.quick")} className="flex flex-wrap gap-2">
              {holdReasons.map((key) => (
                <Button
                  key={key}
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() =>
                    setValue("reason", t(`reason.hold.${key}`), { shouldValidate: true, shouldDirty: true })
                  }
                >
                  {t(`reason.hold.${key}`)}
                </Button>
              ))}
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor={id}>{t("reason.label")}</Label>
            <Textarea
              id={id}
              aria-invalid={errors.reason ? true : undefined}
              aria-describedby={errors.reason ? `${id}-error` : undefined}
              {...register("reason")}
            />
            {errors.reason && (
              <p id={`${id}-error`} role="alert" className="text-sm text-late">
                {errors.reason.message}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              {t("reason.cancel")}
            </Button>
            <Button type="submit" variant={kind === "decline" ? "destructive" : "default"} disabled={isSubmitting}>
              {isSubmitting ? t("reason.sending") : t(`reason.${kind}.action`)}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
