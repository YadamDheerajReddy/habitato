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
import { REASON_MAX } from "@/lib/domain";
import { t } from "@/lib/i18n";

export type ReasonKind = "decline" | "hold" | "resolve" | "reopen" | "appeal" | "priority";

const reasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, t("reason.required"))
    .max(REASON_MAX, t("reason.tooLong", { max: REASON_MAX })),
});

/** Common answers, one tap each. The text can still be changed. */
const quick = {
  hold: ["part", "noOne", "specialist", "approval"],
  resolve: ["repaired", "replaced", "cleaned"],
} as const;
const quickFor = (kind: ReasonKind) =>
  kind === "hold" ? quick.hold.map((key) => t(`reason.hold.${key}`)) : kind === "resolve" ? quick.resolve.map((key) => t(`reason.resolve.${key}`)) : [];

type ReasonDialogProps = {
  kind: ReasonKind;
  /** Leave out when something else opens the dialog, through open and onOpenChange. */
  trigger?: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Where the keyboard goes when it closes, if there is no trigger. */
  returnTo?: HTMLElement | null;
  /** Anything else this step asks for, above the text. */
  children?: ReactNode;
  /** True closes the dialog. Words are shown as the problem. Otherwise it stays as it is, with the person's text still in it. */
  onConfirm: (reason: string) => Promise<true | string | null>;
};

export function ReasonDialog({ kind, trigger, open: openNow, onOpenChange, returnTo, children, onConfirm }: ReasonDialogProps) {
  const [openHere, setOpenHere] = useState(false);
  const open = openNow ?? openHere;
  const setOpen = onOpenChange ?? setOpenHere;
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
    const answer = await onConfirm(reason).catch(() => t("reason.failed"));
    if (answer !== true) return answer ? setError("reason", { message: answer }) : undefined;
    setOpen(false);
    reset();
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger && <DialogTrigger asChild>{trigger}</DialogTrigger>}
      <DialogContent showCloseButton={false} onCloseAutoFocus={(event) => { if (returnTo) { event.preventDefault(); returnTo.focus(); } }}>
        <DialogHeader>
          <DialogTitle className="pr-0">{t(`reason.${kind}.title`)}</DialogTitle>
          <DialogDescription className="text-base">{t("reason.readers")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="grid gap-4">
          {children}
          {quickFor(kind).length > 0 && (
            <div role="group" aria-label={t("reason.quick")} className="flex flex-wrap gap-2">
              {quickFor(kind).map((words) => (
                <Button
                  key={words}
                  type="button"
                  variant="outline"
                  className="rounded-full"
                  onClick={() =>
                    setValue("reason", words, { shouldValidate: true, shouldDirty: true })
                  }
                >
                  {words}
                </Button>
              ))}
            </div>
          )}
          <div className="grid gap-2">
            <Label htmlFor={id}>{t(kind === "resolve" ? "reason.note" : "reason.label")}</Label>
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
