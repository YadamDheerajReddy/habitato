import { describe, expect, it } from "vitest";
import { insidePath, loginPath, startPath } from "./paths";

describe("where sign-in may lead", () => {
  it.each(["/", "/c/skyline/report?place=1", "/join?code=ABCD-EFGH-JKLM", "/q/abc#top"])("allows %s", (path) => {
    expect(insidePath(path)).toBe(path);
  });
  it.each([
    "https://evil.example", "//evil.example", "/\\evil.example", "\\\\evil.example", "/\t/evil.example", "/\n//evil.example",
    "javascript:alert(1)", "evil.example", "", " /c/x", "/..//evil.example", "/login?next=/login", "/auth/callback", null, undefined, ["/c"], "/" + "a".repeat(600),
  ])("refuses %j", (path) => {
    expect(insidePath(path)).toBeNull();
  });
  it("keeps the whole address when it goes through the sign-in page", () => {
    const next = "/join?code=ABCD&x=1";
    expect(new URL(loginPath(next), "https://x.invalid").searchParams.get("next")).toBe(next);
    expect(loginPath(null)).toBe("/login");
  });
  it("starts each role on its own page", () => {
    expect(startPath("sky", "staff")).toBe("/c/sky/jobs");
    expect(startPath("sky", "resident")).toBe("/c/sky");
  });
});
