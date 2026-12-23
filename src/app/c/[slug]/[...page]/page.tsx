import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Message } from "@/components/states/message";
import { NAV_PATHS, phoneMenu, sideMenu, type NavKey } from "@/components/shell/navigation";
import { t } from "@/lib/i18n";
import { requireMember } from "@/lib/session";

type Props = PageProps<"/c/[slug]/[...page]">;

const keyFor = (page: string[]) =>
  (Object.keys(NAV_PATHS) as (keyof typeof NAV_PATHS)[]).find((key) => NAV_PATHS[key] === `/${page.join("/")}`);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const key = keyFor((await params).page);
  return key ? { title: t(`nav.${key}`) } : {};
}

/** Menu items whose screens arrive in later phases. Anything not in this person's menu does not exist for them. */
export default async function LaterPage({ params }: Props) {
  const { slug, page } = await params;
  const place = await requireMember(slug);
  const viewer = { type: place.type, role: place.role, handler: place.handles_sensitive, livesHere: place.lives_here };
  const key: NavKey | undefined = keyFor(page);
  if (!key || !(key === "inbox" || sideMenu(viewer).includes(key) || phoneMenu(viewer).includes(key))) notFound();
  return <Message heading="h1" title={t(`nav.${key}`)} body={t("states.notBuilt")} />;
}
