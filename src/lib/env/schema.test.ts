import { describe, expect, it } from "vitest";
import { parseSettings, serverSchema } from "./schema";

const good = {
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_example_only_000",
  NEXT_PUBLIC_APP_URL: "http://localhost:3000",
  SUPABASE_SECRET_KEY: "example-secret-for-tests-only",
  NEXT_PUBLIC_VAPID_PUBLIC_KEY: "p".repeat(87),
  VAPID_PRIVATE_KEY: "k".repeat(43),
  WORKER_SECRET: "w".repeat(43),
};

describe("settings", () => {
  it("accepts the ones needed now, and treats blank later ones as not set", () => {
    const settings = parseSettings(serverSchema, { ...good, GEMINI_API_KEY: "" });
    expect(settings.GEMINI_API_KEY).toBeUndefined();
    expect(settings.DEMO_MODE).toBe("false");
  });

  it.each(Object.keys(good))("names %s when it is missing or blank", (name) => {
    expect(() => parseSettings(serverSchema, { ...good, [name]: undefined })).toThrow(`${name}: missing`);
    expect(() => parseSettings(serverSchema, { ...good, [name]: " " })).toThrow(`${name}: missing`);
  });

  it("refuses a secret key in the public slot, without repeating it", () => {
    const secret = "sb_secret_do_not_print_this_value";
    const attempt = () =>
      parseSettings(serverSchema, { ...good, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: secret });
    expect(attempt).toThrow("This is a secret key");
    expect(attempt).not.toThrow(secret);
  });
});
