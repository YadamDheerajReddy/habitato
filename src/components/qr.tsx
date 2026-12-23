import { encode } from "uqr";
import { cn } from "cn";

/** Dark on white in both themes, with the empty border scanners need. */
export function Qr({ value, label, className }: { value: string; label: string; className?: string }) {
  const { data, size } = encode(value, { ecc: "M", border: 4 });
  const path = data.map((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : "")).join("")).join("");
  return (
    <svg role="img" aria-label={label} viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" className={cn("rounded-md bg-sheet text-sheet-ink", className)}>
      <rect width={size} height={size} className="fill-sheet" />
      <path d={path} fill="currentColor" />
    </svg>
  );
}
