"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { t } from "@/lib/i18n";
import { failureText, type Result } from "@/lib/result";

/** Runs one change, shows what went wrong beside the form, and says when it is saved. */
export function useSave() {
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState<string>();
  const save = (work: () => Promise<Result>, after?: () => void) =>
    start(async () => {
      setProblem(undefined);
      const result = await work();
      if (!result.ok) return setProblem(failureText(result));
      toast.success(t("form.saved"));
      after?.();
    });
  return { pending, problem, setProblem, save };
}
