import { expect, it } from "vitest";
import { issueCode, splitReport } from "./text";

it.each([
  ["Lift is stuck", "Lift is stuck", ""],
  ["  Lift is stuck.  ", "Lift is stuck", ""],
  ["Lift is stuck. Someone is inside!", "Lift is stuck", "Someone is inside!"],
  ["Tap leaks\nSince Monday", "Tap leaks", "Since Monday"],
  ["Leak! In flat 4", "Leak!", "In flat 4"],
  ["No. 4 pump is loud", "No. 4 pump is loud", ""],
  ["नल टपक रहा है। कल से।", "नल टपक रहा है", "कल से।"],
])("splits %j", (text, title, description) => {
  expect(splitReport(text)).toEqual({ title, description });
});

it("cuts a long sentence at a word and keeps all of it below", () => {
  const long = "water is dripping from the ceiling near the stairs ".repeat(6).trim();
  const { title, description } = splitReport(long);
  expect(title.length).toBeLessThanOrEqual(120);
  expect(title).toMatch(/[a-z]…$/);
  expect(long.startsWith(title.slice(0, -1))).toBe(true);
  expect(description).toBe(long);
});

it("copes with one endless word, emoji included", () => {
  for (const text of ["a".repeat(300), "😀".repeat(200)]) {
    const { title } = splitReport(text);
    expect(title.length).toBeLessThanOrEqual(120);
    expect(title.isWellFormed()).toBe(true);
  }
});

it("writes codes like the database", () => {
  expect([issueCode("SKY", 7), issueCode("SKY", 12345)]).toEqual(["SKY-0007", "SKY-12345"]);
});
