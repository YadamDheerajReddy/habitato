import { useId } from "react";

export type BlockShape = { name: string; floors: number; columns: number };

const STEP = 12;

/** The buildings with every window dark. Phase 6 lights them. */
export function Blocks({ blocks, label }: { blocks: BlockShape[]; label: string }) {
  const id = useId();
  const tallest = Math.max(1, ...blocks.map((block) => block.floors));
  return (
    <div role="img" aria-label={label} className="flex items-end gap-3 overflow-x-auto rounded-md border bg-card px-4 pt-6">
      {blocks.map((block, index) => {
        const width = block.columns * STEP + 6;
        const height = block.floors * STEP + 8;
        // A very tall or wide block shrinks, so the drawing always fits a phone.
        const scale = Math.min(1.6, 150 / (tallest * STEP + 8), 220 / width);
        return (
          <figure key={index} className="shrink-0 text-center">
            <svg width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className="mx-auto block">
              <defs>
                <pattern id={`${id}-${index}`} x="3" y="4" width={STEP} height={STEP} patternUnits="userSpaceOnUse">
                  <rect x="3" y="3" width="6" height="7" rx="1" className="fill-peacock-active" />
                </pattern>
              </defs>
              <rect width={width} height={height} rx="2" className="fill-peacock" />
              <rect x="3" y="4" width={width - 6} height={height - 8} fill={`url(#${id}-${index})`} />
            </svg>
            <figcaption className="max-w-24 truncate border-t py-2 text-sm">{block.name || "\u00a0"}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}
