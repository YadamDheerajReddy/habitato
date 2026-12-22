import { expect, it } from "vitest";
import { buildCsp } from "./csp";

const input = { nonce: "abc", supabaseUrl: "https://x.supabase.co/", appUrl: "https://h.vercel.app", isDev: false };

it("allows only nonced scripts, and never inline or eval, in production", () => {
  const scripts = buildCsp(input).split("; ").find((rule) => rule.startsWith("script-src"));
  expect(scripts).toBe("script-src 'self' 'nonce-abc' 'strict-dynamic'");
});

it("blocks framing and allows Supabase pages and live updates", () => {
  const csp = buildCsp(input);
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("connect-src 'self' https://x.supabase.co wss://x.supabase.co");
});

it("does not force https on a plain http address, so phones can test over Wi-Fi", () => {
  expect(buildCsp({ ...input, appUrl: "http://192.168.1.5:3000" })).not.toContain("upgrade-insecure");
  expect(buildCsp(input)).toContain("upgrade-insecure-requests");
});
