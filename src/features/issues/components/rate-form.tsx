"use client";

import { useState, useTransition } from "react";
import { Star } from "lucide-react";
import { cn } from "cn";
import { Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { rateIssue } from "../actions";
import { FEEDBACK_MAX } from "../schema";

export function Stars({ rating }: { rating: number }) {
  return (
    <span className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((n) => <Star key={n} aria-hidden="true" className={cn("size-5", n <= rating ? "fill-lit text-status-active" : "text-control")} />)}
      <span className="ml-1 font-semibold">{t("rating.result", { n: rating })}</span>
    </span>
  );
}

/** Shown once, after "Yes, fixed". */
export function RateForm({ issue }: { issue: string }) {
  const [rating, setRating] = useState(0);
  const [words, setWords] = useState("");
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form className="grid justify-items-start gap-4 rounded-md border bg-card p-4" onSubmit={(event) => {
      event.preventDefault();
      if (!rating) return setProblem(t("rating.missing"));
      start(async () => {
        setProblem(undefined);
        try {
          const result = await rateIssue({ issue, rating, feedback: words });
          if (!result.ok) setProblem(failureText(result));
        } catch {
          setProblem(t("issue.noSignal"));
        }
      });
    }}>
      <fieldset>
        <legend className="type-section">{t("rating.title")}</legend>
        <div className="mt-2 flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className="flex size-12 cursor-pointer items-center justify-center rounded-md has-focus-visible:outline-2 has-focus-visible:outline-ring">
              <input type="radio" name="rating" value={n} checked={rating === n} onChange={() => { setRating(n); setProblem(undefined); }} className="sr-only" aria-label={n === 1 ? t("rating.star") : t("rating.manyStars", { n })} />
              <Star aria-hidden="true" className={cn("size-8", n <= rating ? "fill-lit text-status-active" : "text-control")} />
            </label>
          ))}
        </div>
      </fieldset>
      <Field label={t("rating.words")} className="w-full">
        {(control) => <Input {...control} value={words} maxLength={FEEDBACK_MAX} onChange={(event) => setWords(event.target.value)} />}
      </Field>
      <FormError>{problem}</FormError>
      <Button type="submit" disabled={pending}>{t("rating.send")}</Button>
    </form>
  );
}
