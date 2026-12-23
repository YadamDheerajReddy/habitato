import type { ReactNode } from "react";
import { useId } from "react";

type Props<T extends string> = {
  legend: string;
  name: string;
  value: T | null;
  options: { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  /** Said under the title when the app chose, not the person. */
  note?: string;
  error?: string;
};

/** Choices as chips: one tap each, and arrow keys move between them. */
export function Chips<T extends string>({ legend, name, value, options, onChange, note, error }: Props<T>) {
  const id = useId();
  return (
    <fieldset className="min-w-0" aria-describedby={`${id}-note${error ? ` ${id}-error` : ""}`}>
      <legend className="font-semibold">{legend}</legend>
      <p id={`${id}-note`} role="status" className="min-h-6 text-sm text-muted-foreground">{note}</p>
      <div className="mt-1 flex flex-wrap gap-2">
        {options.map((option) => (
          <label key={option.value} className="relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-input bg-card px-4 has-checked:border-primary has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="sr-only" />
            {option.icon}{option.label}
          </label>
        ))}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="mt-2 text-sm text-late">{error}</p>}
    </fieldset>
  );
}
