import { describe, expect, it } from "vitest";
import { addFingerprints } from "../../../scripts/save-fingerprints.mjs";

const row = (date: string, letter: string) => ({ date, entries: 12, fingerprint: letter.repeat(64) });

describe("the public file of fingerprints", () => {
  it("starts with a heading, then only ever adds lines", () => {
    const first = addFingerprints("", { fingerprints: [row("2026-12-27", "b"), row("2026-12-26", "a")] });
    expect(first).toEqual({ added: 2, text: `date,entries,fingerprint\n2026-12-26,12,${"a".repeat(64)}\n2026-12-27,12,${"b".repeat(64)}\n` });
    expect(addFingerprints(first.text, { fingerprints: [row("2026-12-27", "b")] })).toEqual({ added: 0, text: first.text });
    // A rewritten past shows up as a second line for the same day. The first one stays.
    const changed = addFingerprints(first.text, { fingerprints: [row("2026-12-26", "c")] });
    expect(changed.text.startsWith(first.text)).toBe(true);
    expect(changed.added).toBe(1);
  });
  it.each([null, {}, { fingerprints: [{ date: "2026-12-27", entries: 1, fingerprint: "x\n=cmd()" }] }, { fingerprints: [{ ...row("2026-12-27", "a"), entries: -1 }] }])("refuses %j", (answer) => {
    expect(() => addFingerprints("", answer)).toThrow();
  });
});
