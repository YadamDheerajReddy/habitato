"use client";

import { useOptimistic, useState } from "react";
import Link from "next/link";
import { Camera, ChevronRight, Clock, MapPin, Pause, Play } from "lucide-react";
import { StatusChip } from "@/components/issue/status-chip";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useWork, type Guess } from "@/features/issues/components/use-work";
import type { WorkTools } from "@/features/issues/components/work-dialogs";
import type { WorkCard } from "@/features/issues/queries";
import { t } from "@/lib/i18n";
import { deadlineState, deadlineText } from "@/lib/time/deadline";
import { useServerNow } from "@/lib/time/use-server-now";
import { useReady } from "@/lib/use-ready";
import { JobsIntro } from "./intro";

type Job = WorkCard & { place: string; due: string };

/** One job at a time, in large type: where, what, by when, and one big button. */
export function Jobs({ slug, jobs, now: loadedAt, tools }: { slug: string; jobs: Job[]; now: string; tools: WorkTools }) {
  const now = useServerNow(loadedAt);
  const [shown, guess] = useOptimistic(jobs, (all, next: Guess) => all.map((job) => (job.id === next.id ? { ...job, ...next, actions: [] } : job)));
  const { run, pending, dialog } = useWork({ tools, guess, camera: true });
  const [picked, setPicked] = useState<string>();
  const ready = useReady();
  const todo = shown.filter((job) => job.status !== "resolved");
  const waiting = shown.filter((job) => job.status === "resolved");
  // The one being worked on stays in front while others arrive.
  const current = todo.find((job) => job.id === picked) ?? todo.find((job) => job.status === "in_progress") ?? todo[0];
  const rest = todo.filter((job) => job !== current);
  const main = current?.actions.find((action) => action === "start" || action === "resume" || action === "resolve");
  const state = (job: Job) => deadlineState({ startedAt: new Date(job.startedAt), dueAt: new Date(job.dueAt), now, heldSince: job.heldSince ? new Date(job.heldSince) : null });
  return (
    <div className="grid max-w-2xl gap-6">
      <h1 className="type-title">{t("jobs.title")}</h1>
      <JobsIntro />
      <Tabs defaultValue="todo" className="gap-6">
        <TabsList className="w-full">
          <TabsTrigger value="todo" className="whitespace-normal">{t("jobs.todo")} <span className="tabular-nums">{todo.length}</span></TabsTrigger>
          <TabsTrigger value="waiting" className="px-2 whitespace-normal">{t("jobs.waiting")} <span className="tabular-nums">{waiting.length}</span></TabsTrigger>
        </TabsList>
        <TabsContent value="todo" className="grid gap-6">
          {!current ? <Message title={t("jobs.none")} body={t("jobs.noneBody")} className="mx-0" /> : (
            <article aria-labelledby="job" className="grid gap-5 rounded-lg border bg-card p-5">
              <p className="flex items-start gap-3 text-xl font-semibold"><MapPin aria-hidden="true" className="mt-0.5 size-6 shrink-0" /><span className="min-w-0 break-words">{current.place}</span></p>
              <div className="grid gap-2">
                <p className="type-code text-muted-foreground">{current.code}</p>
                <h2 id="job" className="text-2xl font-semibold break-words">{current.title}</h2>
                {current.description && <p className="line-clamp-4 text-lg break-words whitespace-pre-wrap">{current.description}</p>}
              </div>
              <p className="flex items-start gap-3 text-xl"><Clock aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
                <span><span className="block">{t("jobs.by", { time: current.due })}</span><span className={state(current).kind === "late" ? "block font-semibold text-late" : "block text-muted-foreground"}>{deadlineText(state(current), t)}</span></span>
              </p>
              {current.status !== "assigned" && <StatusChip status={current.status} className="justify-self-start" />}
              {main && <Button className="h-16 w-full text-xl" disabled={pending || !ready} onClick={(event) => run(main, current, event.currentTarget)}>{main === "resolve" ? <Camera aria-hidden="true" className="size-6!" /> : <Play aria-hidden="true" className="size-6!" />}{t(`work.actions.${main}`)}</Button>}
              {current.actions.includes("hold") && <Button variant="outline" className="h-14 w-full text-lg" disabled={pending || !ready} onClick={(event) => run("hold", current, event.currentTarget)}><Pause aria-hidden="true" />{t("work.actions.hold")}</Button>}
              <Link href={`/c/${slug}/issues/${current.number}`} className="flex min-h-11 items-center justify-self-start font-semibold text-ring underline-offset-4 hover:underline">{t("jobs.details")}</Link>
            </article>
          )}
          {rest.length > 0 && (
            <section aria-labelledby="next" className="grid gap-3">
              <h2 id="next" className="type-section">{t("jobs.next")}</h2>
              <ul className="divide-y rounded-md border bg-card">
                {rest.map((job) => (
                  <li key={job.id}>
                    <button type="button" onClick={() => { setPicked(job.id); document.getElementById("main")?.scrollIntoView(); }} className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left hover:bg-subtle">
                      <span className="min-w-0 flex-1"><span className="block text-lg font-semibold break-words">{job.title}</span><span className="block text-muted-foreground">{job.place}</span></span>
                      <span className={state(job).kind === "late" ? "shrink-0 text-sm font-semibold text-late" : "shrink-0 text-sm text-muted-foreground"}>{deadlineText(state(job), t)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </TabsContent>
        <TabsContent value="waiting">
          {waiting.length === 0 ? <Message title={t("jobs.noneWaiting")} body={t("jobs.noneWaitingBody")} className="mx-0" /> : (
            <ul className="divide-y rounded-md border bg-card">
              {waiting.map((job) => (
                <li key={job.id}>
                  <Link href={`/c/${slug}/issues/${job.number}`} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-subtle">
                    <span className="min-w-0 flex-1"><span className="block text-lg font-semibold break-words">{job.title}</span><span className="block text-muted-foreground">{job.place}</span></span>
                    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </TabsContent>
      </Tabs>
      {dialog}
    </div>
  );
}
