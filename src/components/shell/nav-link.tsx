"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  ClipboardList,
  Columns3,
  DoorOpen,
  Home,
  LineChart,
  List,
  LockKeyhole,
  Megaphone,
  Plus,
  Settings,
  UserPlus,
  UserRound,
  Users,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { cn } from "cn";
import { t } from "@/lib/i18n";
import type { NavKey } from "./navigation";
import { UnreadBadge } from "./unread";

const icons: Record<NavKey, LucideIcon> = {
  home: Home,
  issues: List,
  report: Plus,
  inbox: Bell,
  jobs: Wrench,
  gate: DoorOpen,
  board: Columns3,
  people: Users,
  mine: ClipboardList,
  notices: Megaphone,
  transparency: LineChart,
  safeDesk: LockKeyhole,
  guests: UserPlus,
  settings: Settings,
  me: UserRound,
};

const looks = {
  bottom:
    "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-md text-xs text-muted-foreground aria-[current=page]:font-semibold aria-[current=page]:text-primary",
  bottomReport: "mx-1 flex h-12 w-14 items-center justify-center rounded-lg bg-primary text-primary-foreground",
  side: "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md px-1 text-center text-xs text-peacock-foreground hover:bg-peacock-active/60 focus-visible:outline-peacock-foreground aria-[current=page]:bg-peacock-active aria-[current=page]:font-semibold lg:min-h-11 lg:flex-row lg:justify-start lg:gap-3 lg:px-3 lg:text-left lg:text-base",
  sideReport:
    "flex min-h-14 flex-col items-center justify-center gap-1 rounded-md bg-lit px-1 text-xs font-semibold text-lit-foreground hover:bg-lit/90 focus-visible:outline-peacock-foreground lg:min-h-11 lg:flex-row lg:gap-2 lg:text-base",
  header:
    "relative flex size-11 items-center justify-center rounded-md hover:bg-subtle aria-[current=page]:text-primary",
};

export function NavLink({ item, href, look }: { item: NavKey; href: string; look: keyof typeof looks }) {
  const pathname = usePathname();
  const Icon = icons[item];
  const iconOnly = look === "bottomReport" || look === "header";
  return (
    <Link href={href} aria-current={pathname === href ? "page" : undefined} className={looks[look]}>
      <span className="relative shrink-0">
        <Icon aria-hidden="true" className={look === "bottomReport" ? "size-6" : "size-5"} />
        {item === "inbox" && <UnreadBadge className="absolute -top-1.5 left-2.5" />}
      </span>
      <span className={cn(iconOnly && "sr-only")}>{t(`nav.${item}`)}</span>
    </Link>
  );
}
