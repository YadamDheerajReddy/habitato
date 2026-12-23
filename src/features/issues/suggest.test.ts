import { describe, expect, it } from "vitest";
import type { Priority } from "@/lib/domain";
import { suggestCategory, suggestPriority } from "./suggest";

const make = (...keys: string[]) => keys.map((key) => ({ key, default_priority: "medium" as Priority }));
const all = make("plumbing", "electrical", "lift", "security", "cleaning", "internet", "noise", "parking", "mess", "furniture", "other", "conduct");
const guess = (text: string, place = "", from = all) => suggestCategory(text, place, from)?.key ?? null;

describe("category from words", () => {
  it.each([
    ["Water dripping from the ceiling near the stairs", "plumbing"],
    ["Corridor light flickers", "electrical"],
    ["Lift stops at floor 3", "lift"],
    ["Gate barrier will not lift up", "security"],
    ["Garbage not collected since Monday", "cleaning"],
    ["WiFi is very slow", "internet"],
    ["Loud music after midnight", "noise"],
    ["Someone parked a car in my place", "parking"],
    ["Food was stale at dinner", "mess"],
    ["The chair in my room is broken", "furniture"],
    ["bathroom mein paani nahi aa raha", "plumbing"],
    ["neellu ravatledu", "plumbing"],
    ["बिजली नहीं है", "electrical"],
    ["कचरा नहीं उठाया", "cleaning"],
    ["లిఫ్ట్ పని చేయడం లేదు", "lift"],
    ["నీళ్ళు రావట్లేదు", "plumbing"],
  ])("%s", (text, key) => expect(guess(text)).toBe(key));

  it("does not find words inside other words", () => {
    expect(guess("The tapestry fell in a packet of carpets")).toBeNull();
  });
  it("offers only what this community uses", () => {
    expect(guess("Someone parked a car here", "", make("plumbing", "other"))).toBeNull();
  });
  it("falls back to the place", () => {
    expect(guess("It is not working", "Cedar, Lift 2")).toBe("lift");
    expect(guess("Water on the floor", "Cedar, Lift 2")).toBe("plumbing");
  });
  it("never sorts something personal as an ordinary problem", () => {
    expect(guess("I was harassed near the water tank")).toBeNull();
    expect(guess("Ragging in the mess")).toBeNull();
  });
});

describe("priority", () => {
  it("keeps the usual one, and raises it for danger, but never to Critical", () => {
    expect(suggestPriority("Paint is peeling", "low")).toBe("low");
    expect(suggestPriority("Sparks from the switch", "medium")).toBe("high");
    expect(suggestPriority("There is no water on our floor", "medium")).toBe("high");
    expect(suggestPriority("Fire in the kitchen", "low")).toBe("high");
    expect(suggestPriority("It rattles", "critical")).toBe("critical");
  });
});
