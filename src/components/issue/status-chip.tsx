import {
  AlarmClock,
  Check,
  CheckCheck,
  CircleDot,
  Eye,
  Merge,
  Pause,
  RotateCcw,
  Undo2,
  UserCheck,
  Wrench,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import type { IssueStatus } from "@/lib/domain";
import { t } from "@/lib/i18n";

export type ChipStatus = IssueStatus | "overdue";

const neutral = "bg-status-neutral-bg text-status-neutral";
const info = "bg-status-info-bg text-status-info";
const active = "bg-status-active-bg text-status-active";
const hold = "bg-status-hold-bg text-status-hold";

const looks: Record<ChipStatus, { icon: LucideIcon; tone: string }> = {
  submitted: { icon: CircleDot, tone: neutral },
  acknowledged: { icon: Eye, tone: info },
  assigned: { icon: UserCheck, tone: info },
  in_progress: { icon: Wrench, tone: active },
  on_hold: { icon: Pause, tone: hold },
  resolved: { icon: Check, tone: "bg-status-ok-bg text-status-ok" },
  closed: { icon: CheckCheck, tone: neutral },
  reopened: { icon: RotateCcw, tone: active },
  declined: { icon: X, tone: hold },
  merged: { icon: Merge, tone: neutral },
  withdrawn: { icon: Undo2, tone: neutral },
  overdue: { icon: AlarmClock, tone: "bg-status-late-bg text-status-late" },
};

/** Shows a status as an icon, a word and a colour. Pass "overdue" in place of the status when late. */
export function StatusChip({ status, className }: { status: ChipStatus; className?: string }) {
  const { icon: Icon, tone } = looks[status];
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {t(`status.${status}`)}
    </span>
  );
}
