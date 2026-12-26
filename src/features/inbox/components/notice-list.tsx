"use client";

import { useOptimistic, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { cn } from "cn";
import { FormError } from "@/components/form/field";
import { useUnread } from "@/components/shell/unread";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { useReady } from "@/lib/use-ready";
import { markRead } from "../actions";

export type Row = { id: string; title: string; href: string; when: string; full: string; at: string; unread: boolean };

/** `until` is when this list was read, so news that arrives meanwhile stays unread. */
export function NoticeList({ rows, until }: { rows: Row[]; until: string }) {
  const router = useRouter();
  const ready = useReady();
  const { count, look } = useUnread();
  const [allRead, setAllRead] = useOptimistic(false);
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const readAll = () =>
    start(async () => {
      setProblem(undefined);
      setAllRead(true);
      const result = await markRead({ until }).catch(() => ({ ok: false, code: "FAILED" }) as const);
      if (!result.ok) return setProblem(failureText(result));
      look();
      router.refresh();
    });
  return (
    <div className="grid gap-4">
      {(count > 0 || rows.some((row) => row.unread)) && (
        <Button variant="outline" className="justify-self-start" disabled={pending || !ready} onClick={readAll}>{t("inbox.readAll")}</Button>
      )}
      <FormError>{problem}</FormError>
      <ul className="divide-y rounded-md border bg-card">
        {rows.map((row) => {
          const unread = row.unread && !allRead;
          return (
            <li key={row.id}>
              <Link href={row.href} onClick={() => { if (unread) void markRead({ ids: [row.id] }).then(look, () => {}); }} className="flex items-center gap-3 px-4 py-3 hover:bg-subtle">
                <span aria-hidden="true" className={cn("size-2.5 shrink-0 rounded-full", unread && "bg-primary")} />
                <span className="min-w-0 flex-1">
                  <span className={cn("block break-words", unread && "font-semibold")}>{unread && <span className="sr-only">{t("inbox.new")} </span>}{row.title}</span>
                  <time dateTime={row.at} title={row.full} className="block text-sm text-muted-foreground">{row.when}</time>
                </span>
                <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
