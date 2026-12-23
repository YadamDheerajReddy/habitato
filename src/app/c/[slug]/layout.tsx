import { AppShell } from "@/components/shell/app-shell";
import { Toaster } from "@/components/ui/sonner";
import { myPlaces, requireMember } from "@/lib/session";

export default async function CommunityLayout({ children, params }: LayoutProps<"/c/[slug]">) {
  const { slug } = await params;
  const place = await requireMember(slug);
  const others = (await myPlaces()).filter((item) => item.status === "active" && item.slug !== slug);
  return (
    <AppShell
      communityName={place.name}
      base={`/c/${slug}`}
      viewer={{ type: place.type, role: place.role, handler: place.handles_sensitive, livesHere: place.lives_here }}
      others={others.map(({ name, slug, role }) => ({ name, slug, role }))}
    >
      {children}
      <Toaster position="top-center" />
    </AppShell>
  );
}
