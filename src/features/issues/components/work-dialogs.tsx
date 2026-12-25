"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { UserRound } from "lucide-react";
import { ReasonDialog, type ReasonKind } from "@/components/issue/reason-dialog";
import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { PRIORITIES, type CommunityType, type Priority } from "@/lib/domain";
import { t } from "@/lib/i18n";
import type { Result } from "@/lib/result";
import { whenText } from "@/lib/time/when";
import { moveIssue, setPriority } from "../actions";
import { seenOf, suggestWorkers, TARGET, type WorkAction, type WorkIssue, type Worker } from "../work";
import { Chips } from "./chips";
import { PhotoField } from "./photo-field";
import { usePhotos } from "./use-photos";

export type WorkTools = { type: CommunityType; zone: string; workers: Worker[]; minutes: Record<Priority, number> | null };
/** Reports how it went. True closes the dialog; words stay in it. */
export type Finish = (result: Result, said: string) => true | string;
type DialogProps = { issue: WorkIssue; open: boolean; onOpenChange: (open: boolean) => void; returnTo: HTMLElement | null };

const WORK_PHOTOS = 3;

/** Declining and holding need a reason and nothing else. */
export function ReasonOnly({ action, finish, issue, ...dialog }: DialogProps & { action: "decline" | "hold"; finish: Finish }) {
  return (
    <ReasonDialog kind={action} {...dialog}
      onConfirm={async (note) => finish(await moveIssue({ issue: issue.id, to: TARGET[action], note, seen: seenOf(issue) }), t(`history.status.${TARGET[action]}`))} />
  );
}

/** "Mark fixed": a photo of the result, or why there is none, and what was done. */
export function ResolveDialog({ issue, finish, camera, ...dialog }: DialogProps & { finish: Finish; camera: boolean }) {
  const { photos, add, remove, send } = usePhotos("after", WORK_PHOTOS);
  const [why, setWhy] = useState("");
  const [missing, setMissing] = useState(false);
  const usable = photos.filter((photo) => photo.state !== "unreadable");
  return (
    <ReasonDialog kind="resolve" {...dialog} onConfirm={async (note) => {
      if (photos.some((photo) => photo.state === "preparing")) return t("photo.wait");
      if (usable.length === 0 && !why.trim()) { setMissing(true); return null; }
      if (!(await send(issue.id))) return t("work.photoFailed");
      return finish(await moveIssue({ issue: issue.id, to: "resolved", note, noPhoto: usable.length ? undefined : why, seen: seenOf(issue) }), t("jobs.answered"));
    }}>
      <PhotoField photos={photos} onAdd={add} onRemove={remove} max={WORK_PHOTOS} label={t("photo.after")} camera={camera} />
      {usable.length === 0 && (
        <Field label={t("work.noPhotoLabel")} error={missing && !why.trim() ? t("work.noPhotoMissing") : undefined}>
          {(control) => <Input {...control} value={why} maxLength={200} onChange={(event) => setWhy(event.target.value)} />}
        </Field>
      )}
    </ReasonDialog>
  );
}

/** "Not yet", reopening and appealing: what is still wrong, with a photo if it helps. */
export function ReopenDialog({ issue, finish, action, ...dialog }: DialogProps & { finish: Finish; action: "notYet" | "reopen" | "appeal" }) {
  const router = useRouter();
  const { photos, add, remove, send } = usePhotos("comment", WORK_PHOTOS);
  // A closed issue takes no photos, so it is opened first. If a photo then fails, only the photo is sent again.
  const reopened = useRef(false);
  const kind: ReasonKind = action === "appeal" ? "appeal" : "reopen";
  return (
    <ReasonDialog kind={kind} {...dialog} onConfirm={async (note) => {
      if (photos.some((photo) => photo.state === "preparing")) return t("photo.wait");
      if (!reopened.current) {
        const answer = finish(await moveIssue({ issue: issue.id, to: "reopened", note, seen: seenOf(issue) }), t("history.status.reopened"));
        if (answer !== true) return answer;
        reopened.current = true;
      }
      const sent = await send(issue.id);
      router.refresh();
      return sent ? true : t("work.reopenedNoPhoto");
    }}>
      <PhotoField photos={photos} onAdd={add} onRemove={remove} max={WORK_PHOTOS} />
    </ReasonDialog>
  );
}

/** Says what the new deadline will be before it changes (document 05, section 6). */
export function PriorityDialog({ issue, finish, tools, ...dialog }: DialogProps & { finish: Finish; tools: WorkTools }) {
  const [chosen, setChosen] = useState<Priority>();
  const [tried, setTried] = useState(false);
  const [now] = useState(() => new Date());
  const due = chosen && tools.minutes ? new Date(new Date(issue.startedAt).getTime() + tools.minutes[chosen] * 60_000) : null;
  const time = due && whenText(due, now, tools.zone, t);
  return (
    <ReasonDialog kind="priority" {...dialog} onConfirm={async (reason) => {
      setTried(true);
      if (!chosen) return null;
      return finish(await setPriority({ issue: issue.id, priority: chosen, reason, seen: seenOf(issue) }), t("history.priority", { priority: t(`priority.${chosen}`) }));
    }}>
      <Chips<Priority | ""> legend={t("report.priority")} name="new-priority" value={chosen ?? ""} onChange={(next) => setChosen(next || undefined)} error={tried && !chosen ? t("form.chooseOne") : undefined}
        note={due && time ? `${t(due <= now ? "work.newLate" : "work.newDue", { time })} ${t("work.from")}` : ""}
        options={PRIORITIES.filter((item) => item !== issue.priority).map((item) => ({ value: item, label: t(`priority.${item}`) }))} />
    </ReasonDialog>
  );
}

function WorkerList({ title, workers, issue, type, onPick }: { title?: string; workers: Worker[]; issue: WorkIssue; type: CommunityType; onPick: (worker: Worker) => void }) {
  if (workers.length === 0) return null;
  return (
    <section className="grid gap-2" aria-label={title}>
      {title && <h3 className="font-semibold">{title}</h3>}
      <ul className="divide-y rounded-md border">
        {workers.map((worker) => {
          const has = worker.id === issue.assignee && issue.status !== "reopened";
          return (
            <li key={worker.id}>
              <button type="button" disabled={has} onClick={() => onPick(worker)} className="flex min-h-14 w-full items-center gap-3 px-3 py-2 text-left hover:bg-subtle disabled:text-muted-foreground disabled:hover:bg-transparent">
                <UserRound aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
                <span className="min-w-0 flex-1"><span className="block font-semibold break-words">{worker.name}</span><span className="block text-sm text-muted-foreground">{t(`role.${type}.${worker.role}`)}</span></span>
                <span className="shrink-0 text-sm text-muted-foreground">{has ? t("work.has") : worker.jobs === 0 ? t("work.noJobs") : worker.jobs === 1 ? t("work.oneJob") : t("work.jobs", { n: worker.jobs })}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function AssignDialog({ issue, tools, onPick, open, onOpenChange, returnTo }: DialogProps & { tools: WorkTools; onPick: (worker: Worker) => void }) {
  const { suggested, others } = suggestWorkers(tools.workers, issue.category);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent onCloseAutoFocus={(event) => { if (returnTo) { event.preventDefault(); returnTo.focus(); } }}>
        <DialogHeader>
          <DialogTitle className="pr-12">{t("work.assignTitle")}</DialogTitle>
          <DialogDescription className="text-base">{t("work.assignBody")}</DialogDescription>
        </DialogHeader>
        {tools.workers.length === 0 && <p>{t("work.noWorkers")}</p>}
        <WorkerList title={t("work.handles", { category: issue.categoryName })} workers={suggested} issue={issue} type={tools.type} onPick={onPick} />
        <WorkerList title={suggested.length ? t("work.otherPeople") : undefined} workers={others} issue={issue} type={tools.type} onPick={onPick} />
      </DialogContent>
    </Dialog>
  );
}

export function WithdrawDialog({ onConfirm, open, onOpenChange, returnTo }: Omit<DialogProps, "issue"> & { onConfirm: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} onCloseAutoFocus={(event) => { if (returnTo) { event.preventDefault(); returnTo.focus(); } }}>
        <DialogHeader>
          <DialogTitle>{t("work.withdrawTitle")}</DialogTitle>
          <DialogDescription className="text-base">{t("work.withdrawBody")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("reason.cancel")}</Button>
          <Button variant="destructive" onClick={onConfirm}>{t("work.actions.withdraw")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export type Asked = { action: WorkAction; issue: WorkIssue; from: HTMLElement | null; open: boolean; key: number };
