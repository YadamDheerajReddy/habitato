import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { LiveRefresh } from "@/components/live-refresh";
import { Button } from "@/components/ui/button";
import { signOut } from "@/features/auth/actions";
import { t, type MessageKey } from "@/lib/i18n";
import { startPath } from "@/lib/paths";
import { myPlaces, requireUser } from "@/lib/session";

export const metadata: Metadata = { title: t("access.title") };

/** What someone sees when their community is not open to them: waiting, refused, paused or left. */
export default async function AccessPage({ params }: PageProps<"/access/[slug]">) {
  const userId = await requireUser();
  const { slug } = await params;
  const place = (await myPlaces()).find((item) => item.slug === slug);
  if (!place) notFound();
  if (place.status === "active") redirect(startPath(place.slug, place.role));

  const values = { community: place.name, place: place.place ?? place.name };
  const title: MessageKey = `access.${place.status}.title`;
  const body: MessageKey = `access.${place.status}.body`;
  const others = (await myPlaces()).filter((item) => item.status === "active");
  return (
    <div className="grid justify-items-start gap-4">
      {/* Approval and refusal both arrive here without a reload. */}
      <LiveRefresh filter={`user_id=eq.${userId}`} everySeconds={20} />
      <div role="status" className="grid gap-4">
        <h1 className="type-title">{t(title, values)}</h1>
        <p>{t(body, values)}</p>
        {place.status === "declined" && place.decline_reason && (
          <blockquote className="border-l-4 border-border pl-4 whitespace-pre-wrap">{place.decline_reason}</blockquote>
        )}
      </div>
      {place.status === "declined" || place.status === "left" ? (
        <Button asChild><Link href="/join">{t("access.newCode")}</Link></Button>
      ) : null}
      {others.map((item) => (
        <Button key={item.slug} asChild variant="outline">
          <Link href={startPath(item.slug, item.role)}>{t("access.open", { community: item.name })}</Link>
        </Button>
      ))}
      <form action={signOut}><Button type="submit" variant="ghost">{t("me.signOut")}</Button></form>
    </div>
  );
}
