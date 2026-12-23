"use client";

import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** A short time. The full date shows on hover and on keyboard focus. */
export function When({ iso, short, full }: { iso: string; short: string; full: string }) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger className="min-h-6 rounded-sm"><time dateTime={iso}>{short}</time></TooltipTrigger>
        <TooltipContent>{full}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
