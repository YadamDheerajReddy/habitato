import { AlarmClock, Camera, CircleDot, Flag, Merge, MessageSquare, RefreshCw, Star, UserCheck, type LucideIcon } from "lucide-react";
import { When } from "@/components/when";
import type { CommunityType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { fullWhen, whenText } from "@/lib/time/when";
import { actorText, entryText, type HistoryEntry } from "../history";

const icons: Record<HistoryEntry["type"], LucideIcon> = {
  created: CircleDot, status_changed: RefreshCw, assigned: UserCheck, priority_changed: Flag, commented: MessageSquare, attachment_added: Camera,
  escalated: AlarmClock, merged: Merge, rated: Star, identity_disclosed: RefreshCw,
};

/** Newest first: what happened, who did it, and when. */
export function Timeline({ entries, type, zone, now }: { entries: HistoryEntry[]; type: CommunityType; zone: string; now: Date }) {
  return (
    <ol className="grid">
      {entries.map((entry) => {
        const Icon = icons[entry.type];
        const at = new Date(entry.at);
        return (
          <li key={entry.seq} className="group flex gap-3">
            <span aria-hidden="true" className="flex flex-col items-center">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-status-neutral-bg text-status-neutral"><Icon className="size-4" /></span>
              <span className="w-px flex-1 bg-border group-last:hidden" />
            </span>
            <div className="min-w-0 pb-6">
              <p className="font-semibold break-words">{entryText(entry)}</p>
              <div className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground"><span>{actorText(entry, type)},</span><When iso={entry.at} short={whenText(at, now, zone, t)} full={fullWhen(at, zone)} /></div>
              {entry.note && <p className="mt-1 break-words whitespace-pre-wrap">{entry.note}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
