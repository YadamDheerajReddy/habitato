import { ChevronDownIcon } from "lucide-react";
import { cn } from "cn";

/** The phone's own picker. Best for long lists such as flats, and it works with every screen reader. */
export function NativeSelect({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <span className="relative block">
      <select
        className={cn(
          "h-11 w-full min-w-0 appearance-none rounded-lg border border-input bg-card pr-9 pl-3 text-base disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
          className,
        )}
        {...props}
      />
      <ChevronDownIcon aria-hidden="true" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-muted-foreground" />
    </span>
  );
}
