"use client";

import { useOptimistic, useState, useTransition, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Elevation, useRemember, type ElevationView, type LitBlock } from "@/components/elevation/elevation";
import { VIEW_COOKIE, WOKE_COOKIE } from "./schema";

/** The building, and under it the list for the block that was tapped. The choice is in the address, so Back works. */
export function HomeElevation({ blocks, picked, view: firstView, wake, today, headline, children }: {
  blocks: LitBlock[]; picked: string | null; view: ElevationView; wake: boolean; today: string; headline: string[]; children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [pending, start] = useTransition();
  const [chosen, choose] = useOptimistic(picked);
  const [view, setView] = useState(firstView);
  useRemember(VIEW_COOKIE, view, 365);
  useRemember(WOKE_COOKIE, today, 2);
  return (
    <>
      <Elevation blocks={blocks} picked={chosen} view={view} onView={setView} wake={wake} headline={headline}
        onPick={(id) => start(() => { choose(id); router.replace(id ? `${pathname}?block=${id}` : pathname, { scroll: false }); })} />
      <div aria-busy={pending} className="transition-opacity aria-busy:opacity-60">{children}</div>
    </>
  );
}
