import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");

function tokens(block: RegExp): Record<string, string> {
  const body = css.match(block)?.[1] ?? "";
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]]));
}
const light = tokens(/\n:root \{([^}]*)\}/);
const dark = tokens(/\n\.dark \{([^}]*)\}/);
const deviceDark = tokens(/:root:not\(\.light\) \{([^}]*)\}/);

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const text: [string, string][] = [
  ["foreground", "background"],
  ["foreground", "card"],
  ["foreground", "subtle"],
  ["muted", "background"],
  ["muted", "card"],
  ["muted", "subtle"],
  ["ring", "background"],
  ["ring", "card"],
  ["late", "background"],
  ["late", "card"],
  ["ok", "card"],
  ["primary", "card"],
  ["primary-foreground", "primary"],
  ["late-foreground", "late"],
  ["lit-foreground", "lit"],
  ["peacock-foreground", "peacock"],
  ["peacock-foreground", "peacock-active"],
  ...["neutral", "info", "active", "hold", "ok", "late"].map(
    (name): [string, string] => [`status-${name}`, `status-${name}-bg`],
  ),
];

describe("colour tokens", () => {
  it("has the same names in both themes, and the device-dark copy matches .dark", () => {
    expect(Object.keys(light).length).toBeGreaterThan(20);
    expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort());
    expect(deviceDark).toEqual(dark);
  });

  describe.each([
    ["light", light],
    ["dark", dark],
  ])("%s theme", (_, theme) => {
    it.each(text)("%s on %s can be read (4.5:1)", (front, back) => {
      expect(contrast(theme[front], theme[back])).toBeGreaterThanOrEqual(4.5);
    });
    it.each(["background", "card"])("control edges show on %s (3:1)", (back) => {
      expect(contrast(theme.control, theme[back])).toBeGreaterThanOrEqual(3);
    });
  });
});
