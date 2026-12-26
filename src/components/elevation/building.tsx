import type { ReactNode } from "react";
import { useId } from "react";

export const STEP = 12;
const WIDEST = 220;
const TALLEST = 150;

/** The corner of a window inside the drawing. */
export const windowAt = (index: number, columns: number) => ({ x: 6 + (index % columns) * STEP, y: 7 + Math.floor(index / columns) * STEP });

/** One building with every window dark. Dark windows are a single pattern, so a tall block costs a phone nothing. */
export function Building({ floors, columns, tallest = floors, children, className }: { floors: number; columns: number; tallest?: number; children?: ReactNode; className?: string }) {
  const id = useId();
  const width = columns * STEP + 6;
  const height = floors * STEP + 8;
  // A very tall or wide block shrinks, so the drawing always fits a phone.
  const scale = Math.min(1.6, TALLEST / (tallest * STEP + 8), WIDEST / width);
  return (
    <svg width={width * scale} height={height * scale} viewBox={`0 0 ${width} ${height}`} aria-hidden="true" className={className ?? "mx-auto block"} overflow="visible">
      <defs>
        <pattern id={id} x="3" y="4" width={STEP} height={STEP} patternUnits="userSpaceOnUse">
          <rect x="3" y="3" width="6" height="7" rx="1" className="fill-peacock-active" />
        </pattern>
      </defs>
      <rect width={width} height={height} rx="2" className="fill-peacock" />
      <rect x="3" y="4" width={width - 6} height={height - 8} fill={`url(#${id})`} />
      {children}
    </svg>
  );
}
