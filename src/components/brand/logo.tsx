import { cn } from "cn";

type LogoProps = {
  /** "mark" is the icon alone; "full" adds the name. */
  variant?: "full" | "mark";
  /** "peacock" turns the buildings white. "sheet" is for printed things, white in both themes. */
  on?: "surface" | "peacock" | "sheet";
  /** Plays the logo's one moment of motion. First load of the landing page only. */
  animate?: boolean;
  className?: string;
};

/** Paths come from docs/brand/habitato-mark.svg. Set the size with text-* on className. */
export function Logo({ variant = "full", on = "surface", animate = false, className }: LogoProps) {
  const building = on === "peacock" ? "var(--peacock-foreground)" : on === "sheet" ? "var(--peacock)" : "var(--logo-building)";
  const gap = on === "peacock" ? "var(--peacock)" : on === "sheet" ? "var(--sheet)" : "var(--background)";
  const tick = "M27 51 43 66 69 37";
  return (
    <span
      role="img"
      aria-label="Habitato"
      className={cn(
        "inline-flex items-center gap-[0.3em] text-2xl leading-none",
        on === "peacock" ? "text-peacock-foreground" : on === "sheet" ? "text-peacock" : "text-[var(--logo-building)]",
        animate && "logo-animate",
        className,
      )}
    >
      <svg viewBox="0 0 96 96" aria-hidden="true" className="size-[1.35em] shrink-0">
        <path className="logo-building" d="M12 40 34 28V88H12Z" fill={building} />
        <path className="logo-building" d="M62 8 84 20V88H62Z" fill={building} />
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path className="logo-tick" pathLength={1} d={tick} stroke={gap} strokeWidth="20" />
          <path className="logo-tick" pathLength={1} d={tick} stroke="var(--lit)" strokeWidth="12.5" />
        </g>
      </svg>
      {variant === "full" && (
        <span aria-hidden="true" className="font-heading font-[750] tracking-[-0.03em]">
          habitato
        </span>
      )}
    </span>
  );
}
