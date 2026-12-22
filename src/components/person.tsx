import { UserRound } from "lucide-react";
import { cn } from "cn";
import type { CommunityType, MemberRole } from "@/lib/domain";
import { t } from "@/lib/i18n";

type PersonProps = { className?: string } & (
  | { anonymous: true }
  | { anonymous?: false; name: string; role: MemberRole; communityType: CommunityType; photoUrl?: string }
);

function initials(name: string) {
  const words = name.trim().split(/\s+/);
  const picked = words.length > 1 ? [words[0], words[words.length - 1]] : [words[0]];
  // Array.from keeps emoji and combined letters whole.
  return picked.map((word) => Array.from(word)[0]?.toUpperCase() ?? "").join("");
}

/** Shows a person by photo or initials. An anonymous reporter is always "Reporter", never a number. */
export function Person(props: PersonProps) {
  const circle =
    "flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-status-info-bg text-sm font-semibold text-status-info";
  if (props.anonymous) {
    return (
      <div className={cn("flex items-center gap-3", props.className)}>
        <span aria-hidden="true" className={cn(circle, "bg-status-neutral-bg text-status-neutral")}>
          <UserRound className="size-5" />
        </span>
        <span className="font-semibold">{t("person.reporter")}</span>
      </div>
    );
  }
  return (
    <div className={cn("flex min-w-0 items-center gap-3", props.className)}>
      <span aria-hidden="true" className={circle}>
        {props.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link; the optimiser would cache it
          <img src={props.photoUrl} alt="" className="size-full object-cover" />
        ) : (
          initials(props.name)
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">{props.name}</span>
        <span className="block text-sm text-muted-foreground">{t(`role.${props.communityType}.${props.role}`)}</span>
      </span>
    </div>
  );
}
