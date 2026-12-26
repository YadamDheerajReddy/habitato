import { afterEach, expect, it, vi } from "vitest";
import { failure, reason } from "./result";

afterEach(() => vi.restoreAllMocks());

it("logs a code for the unexpected, and never what someone typed", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(failure({ message: "column has value Ana 98765", code: "22001", details: "Ana 98765" })).toEqual({ ok: false, code: "FAILED" });
  expect(failure({ message: "TypeError: fetch failed", code: "", details: "TypeError: fetch failed\n\nCaused by: Error: read ECONNRESET (ECONNRESET)\n at x" })).toEqual({ ok: false, code: "FAILED" });
  expect(log.mock.calls).toEqual([["Unexpected database answer:", "22001"], ["Unexpected database answer:", "ECONNRESET"]]);
  expect(reason({ details: "Ana (98765) said (hello)" })).toBe("no code");
});

it("stays quiet about ordinary refusals", () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(failure({ message: "FORBIDDEN" })).toEqual({ ok: false, code: "FORBIDDEN" });
  expect(log).not.toHaveBeenCalled();
});
