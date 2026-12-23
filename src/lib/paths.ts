import { landingPage, NAV_PATHS } from "@/components/shell/navigation";
import type { MemberRole } from "@/lib/domain";

export const LAST_PLACE_COOKIE = "place";

const INSIDE = "https://inside.invalid";

/** An address inside this app, or null. Anything that could lead elsewhere is refused. */
export function insidePath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 500) return null;
  // Browsers read a backslash as a slash and skip control characters, so neither is allowed.
  if (!/^\/(?!\/)/.test(value) || /[\\\u0000-\u0020\u007f]/.test(value)) return null;
  const url = URL.parse(value, INSIDE);
  if (!url || url.origin !== INSIDE || url.pathname.startsWith("//")) return null;
  // Never bounce between sign-in pages.
  if (/^\/(login|auth)(\/|$)/.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

export const loginPath = (next: string | null) => (next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login");

/** Where a role starts: staff on Jobs, guards on Gate, managers on Board, everyone else on Home. */
export const startPath = (slug: string, role: MemberRole) => {
  const page = landingPage(role);
  return `/c/${slug}${page === "me" ? "" : NAV_PATHS[page]}`;
};
