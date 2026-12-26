import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { t } from "@/lib/i18n";
import { NavLink } from "./nav-link";
import { PlaceSwitch, type OtherPlace } from "./place-switch";
import { NAV_PATHS, phoneMenu, sideMenu, type NavKey, type Viewer } from "./navigation";

type AppShellProps = {
  communityName: string;
  /** Address every menu link starts with, such as /c/skyline-meadows. */
  base: string;
  /** The Me page belongs to the person, not the community. */
  meHref?: string;
  viewer: Viewer;
  /** The person's other communities. */
  others?: OtherPlace[];
  /** Beside the community name: the command box, for those who run the place. */
  tools?: ReactNode;
  children: ReactNode;
};

/** Bottom bar on phones, icon rail on tablets, 232 px side menu on laptops. */
export function AppShell({ communityName, base, meHref = "/me", viewer, others = [], tools, children }: AppShellProps) {
  const href = (item: NavKey) => (item === "me" ? meHref : `${base}${NAV_PATHS[item]}`);
  const bottom = phoneMenu(viewer);
  return (
    <div className="min-h-dvh print:min-h-0 md:pl-[88px] lg:pl-[232px] print:pl-0!">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-card px-4 py-3 font-semibold focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {t("app.skip")}
      </a>

      <nav
        aria-label={t("nav.label")}
        className="fixed inset-y-0 left-0 z-30 hidden w-[88px] flex-col gap-1 overflow-y-auto bg-peacock p-2 md:flex lg:w-[232px] lg:p-4 print:hidden!"
      >
        <span className="flex h-14 items-center justify-center lg:hidden">
          <Logo variant="mark" on="peacock" />
        </span>
        <span className="hidden h-12 items-center px-3 lg:flex">
          <Logo on="peacock" />
        </span>
        <div className="my-2">
          <NavLink item="report" href={href("report")} look="sideReport" />
        </div>
        {sideMenu(viewer).map((item) => (
          <NavLink key={item} item={item} href={href(item)} look="side" />
        ))}
      </nav>

      <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b bg-background px-4 md:px-6 print:hidden">
        <span className="md:hidden">
          <Logo variant="mark" />
        </span>
        <PlaceSwitch name={communityName} others={others} />
        {tools}
        <span className="flex gap-2">
          {/* The committee's phone menu has no room for the inbox, so the bell stays up here for them. */}
          <span className={bottom.includes("inbox") ? "hidden md:block" : undefined}><NavLink item="inbox" href={href("inbox")} look="header" /></span>
          <span className="hidden md:block"><NavLink item="me" href={href("me")} look="header" /></span>
        </span>
      </header>

      <main id="main" tabIndex={-1} className="mx-auto max-w-[1200px] px-4 pt-6 pb-28 outline-none md:px-6 md:pb-12 print:max-w-none print:p-0!">
        {children}
      </main>

      <nav
        aria-label={t("nav.label")}
        className="fixed inset-x-0 bottom-0 z-30 flex items-center border-t bg-card px-2 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
      >
        {bottom.map((item) => (
          <NavLink key={item} item={item} href={href(item)} look={item === "report" ? "bottomReport" : "bottom"} />
        ))}
      </nav>
    </div>
  );
}
