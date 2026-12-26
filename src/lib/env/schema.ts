import { z } from "zod";

/** An empty line in .env means "not set", so `KEY=` is reported as missing. */
const blankToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

const required = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema);
const later = <T extends z.ZodType>(schema: T) => z.preprocess(blankToUndefined, schema.optional());

export const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: required(z.url()),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: required(
    z
      .string()
      .min(20)
      .refine((key) => !key.startsWith("sb_secret_"), {
        message: "This is a secret key. Use the publishable key; this value is sent to browsers",
      }),
  ),
  NEXT_PUBLIC_APP_URL: required(z.url()),
  // Tells browsers which sender to accept pushes from.
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: required(z.string().min(80)),
});

export const serverSchema = publicSchema.extend({
  // Signs photo uploads.
  SUPABASE_SECRET_KEY: required(
    z.string().min(20).refine((key) => !key.startsWith("sb_publishable_"), { message: "This is the publishable key. Use the secret key" }),
  ),
  // Always optional: with no key, keyword rules answer instead (PRD, FR-06).
  GEMINI_API_KEY: later(z.string().min(20)),
  GEMINI_MODEL: later(z.string().min(3)),
  // Signs pushes. Made together with the public one.
  VAPID_PRIVATE_KEY: required(z.string().min(40)),
  // Shown by the database when it wakes the worker. The same value is in Supabase Vault.
  WORKER_SECRET: required(z.string().min(32)),
  DEMO_MODE: z.preprocess(blankToUndefined, z.enum(["true", "false"]).default("false")),
});

/** Checks settings and, on failure, names each bad one without printing its value. */
export function parseSettings<T extends z.ZodType>(schema: T, source: unknown): z.output<T> {
  const result = schema.safeParse(source);
  if (result.success) return result.data;

  const values = source as Record<string, unknown>;
  const lines = result.error.issues.map((issue) => {
    const name = issue.path.join(".");
    const missing = blankToUndefined(values[name]) === undefined;
    return `  - ${name}: ${missing ? "missing" : issue.message}`;
  });
  throw new Error(
    `Habitato cannot start. Fix these settings:\n${lines.join("\n")}\n` +
      "Copy .env.example to .env.local and fill it in, or add them in Vercel > Settings > Environment Variables.",
  );
}
