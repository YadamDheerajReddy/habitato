"use client";

import { useOptimistic, useState, useTransition } from "react";
import { Lock } from "lucide-react";
import { cn } from "cn";
import { Check, Field } from "@/components/form/field";
import { When } from "@/components/when";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { addComment } from "../actions";
import { COMMENT_MAX } from "../schema";

export type ShownComment = { id: string; author: string; body: string; internal: boolean; time: { iso: string; short: string; full: string } | null };
type Props = { issue: string; comments: ShownComment[]; me: string; mayNote: boolean; hidden: boolean };

/** Public comments, and notes that only staff and the office receive. The server never sends a note to anyone else. */
export function Comments({ issue, comments, me, mayNote, hidden }: Props) {
  const [shown, add] = useOptimistic(comments, (all, next: ShownComment) => [...all, next]);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const send = () => {
    const words = body.trim();
    if (!words) return setProblem(t("comments.empty"));
    setProblem(undefined);
    setBody("");
    start(async () => {
      add({ id: "sending", author: me, body: words, internal, time: null });
      try {
        const result = await addComment({ issue, body: words, internal });
        if (result.ok) return;
        setProblem(failureText(result));
      } catch {
        setProblem(t("issue.noSignal"));
      }
      setBody(words);
    });
  };
  return (
    <div className="grid gap-4">
      {shown.length === 0 && <p className="text-muted-foreground">{t("comments.none")}</p>}
      {shown.length > 0 && (
        <ul className="grid gap-3">
          {shown.map((comment) => (
            <li key={comment.id} className={cn("grid gap-1 rounded-md border p-3", comment.internal ? "bg-status-hold-bg text-status-hold" : "bg-card")}>
              <div className="flex flex-wrap items-center gap-x-2 text-sm">
                <span className="font-semibold">{comment.author}</span>
                {comment.internal && <span className="flex items-center gap-1 font-semibold"><Lock aria-hidden="true" className="size-3.5" />{t("comments.internal")}</span>}
                <span className={cn(!comment.internal && "text-muted-foreground")}>{comment.time ? <When iso={comment.time.iso} short={comment.time.short} full={comment.time.full} /> : t("comments.sending")}</span>
              </div>
              <p className="break-words whitespace-pre-wrap">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      <form noValidate className="grid justify-items-start gap-2" onSubmit={(event) => { event.preventDefault(); send(); }}>
        <Field label={t(internal ? "comments.placeholderNote" : "comments.label")} hint={internal ? undefined : t(hidden ? "comments.hidden" : "comments.readers")} error={problem} className="w-full">
          {(control) => <Textarea {...control} value={body} maxLength={COMMENT_MAX} rows={3} onChange={(event) => setBody(event.target.value)} />}
        </Field>
        {mayNote && <Check label={t("comments.internal")} hint={t("comments.internalHint")} checked={internal} onChange={(event) => setInternal(event.target.checked)} />}
        <Button type="submit" variant="outline" disabled={pending}>{t("comments.send")}</Button>
      </form>
    </div>
  );
}
