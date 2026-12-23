import { Skeleton } from "@/components/ui/skeleton";
import { t } from "@/lib/i18n";

export default function Loading() {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{t("states.loading")}</span>
      <Skeleton className="h-9 w-56 max-w-full" />
      <Skeleton className="h-5 w-80 max-w-full" />
      {[1, 2, 3, 4].map((row) => <Skeleton key={row} className="h-16 w-full" />)}
    </div>
  );
}
