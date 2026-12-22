import type { ReactNode } from "react";
import { cn } from "cn";

type MessageProps = { title: string; body?: string; action?: ReactNode; heading?: "h1" | "h2" | "h3"; className?: string };

/** One layout for empty, error and not-found states, so they always read the same way. */
export function Message({ title, body, action, heading: Heading = "h2", className }: MessageProps) {
  return (
    <div className={cn("mx-auto flex max-w-md flex-col items-start gap-3 py-12", className)}>
      <Heading className="type-section">{title}</Heading>
      {body && <p className="text-muted-foreground">{body}</p>}
      {action}
    </div>
  );
}
