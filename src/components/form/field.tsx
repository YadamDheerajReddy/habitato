import { useId, type ReactNode } from "react";
import { cn } from "cn";
import { Label } from "@/components/ui/label";

type Control = { id: string; "aria-invalid"?: true; "aria-describedby"?: string };
type FieldProps = { label: string; hint?: string; error?: string; className?: string; children: (control: Control) => ReactNode };

/** A label, the control, a hint, and the error beside it. */
export function Field({ label, hint, error, className, children }: FieldProps) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className={cn("grid content-start gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": described || undefined })}
      {hint && <p id={`${id}-hint`} className="text-sm text-muted-foreground">{hint}</p>}
      {error && <p id={`${id}-error`} role="alert" className="text-sm text-late">{error}</p>}
    </div>
  );
}

export function FormError({ children }: { children?: ReactNode }) {
  if (!children) return null;
  return <p role="alert" className="rounded-md bg-status-late-bg px-3 py-2 text-status-late">{children}</p>;
}

type CheckProps = Omit<React.ComponentProps<"input">, "type"> & { label: string; hint?: string };

/** A whole-row tap target, 44 px high. */
export function Check({ label, hint, className, ...props }: CheckProps) {
  const id = useId();
  return (
    <label className={cn("flex min-h-11 cursor-pointer items-start gap-3 py-2 has-disabled:cursor-default has-disabled:opacity-60", className)}>
      <input type="checkbox" aria-describedby={hint ? id : undefined} className="mt-0.5 size-5 shrink-0 accent-primary" {...props} />
      <span>
        <span className="block">{label}</span>
        {hint && <span id={id} className="block text-sm text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}

type ChoiceProps<T extends string> = {
  legend: string;
  name: string;
  value: T | undefined;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
  error?: string;
};

/** A few plain choices, shown as rows that can be tapped anywhere. */
export function Choice<T extends string>({ legend, name, value, options, onChange, error }: ChoiceProps<T>) {
  const id = useId();
  return (
    <fieldset className="grid gap-2" aria-describedby={error ? id : undefined}>
      <legend className="mb-2 text-base font-semibold">{legend}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-input bg-card px-3 py-2.5 has-checked:border-primary has-checked:ring-1 has-checked:ring-primary"
          >
            <input type="radio" name={name} value={option.value} checked={value === option.value} onChange={() => onChange(option.value)} className="mt-1 size-4 shrink-0 accent-primary" />
            <span>
              <span className="block font-semibold">{option.label}</span>
              {option.hint && <span className="block text-sm text-muted-foreground">{option.hint}</span>}
            </span>
          </label>
        ))}
      </div>
      {error && <p id={id} role="alert" className="text-sm text-late">{error}</p>}
    </fieldset>
  );
}
