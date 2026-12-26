import { AppShell } from "@/components/shell/app-shell";
import { UnreadProvider } from "@/components/shell/unread";
import { KeepPush } from "@/features/inbox/components/seen";
import { countUnread } from "@/features/inbox/queries";
import { CommandBox } from "@/features/issues/components/command-box";
import { managesIssues } from "@/features/issues/queries";
import { Toaster } from "@/components/ui/sonner";
import { myPlaces, requireMember, requireUser } from "@/lib/session";

export default async function CommunityLayout({ children, params }: LayoutProps<"/c/[slug]">) {
  const { slug } = await params;
  const place = await requireMember(slug);
  const [userId, unread] = await Promise.all([requireUser(), countUnread()]);
  const others = (await myPlaces()).filter((item) => item.status === "active" && item.slug !== slug);
  const viewer = { type: place.type, role: place.role, handler: place.handles_sensitive, livesHere: place.lives_here };
  return (
    <UnreadProvider userId={userId} initial={unread}><AppShell
      communityName={place.name}
      base={`/c/${slug}`}
      viewer={viewer}
      tools={managesIssues(place.role) && <CommandBox community={place.community_id} slug={slug} viewer={viewer} />}
      others={others.map(({ name, slug, role }) => ({ name, slug, role }))}
    >
      {children}
      <Toaster position="top-center" />
      <KeepPush userId={userId} />
    </AppShell></UnreadProvider>
  );
}
