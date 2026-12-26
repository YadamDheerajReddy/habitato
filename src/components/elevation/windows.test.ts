import { describe, expect, it } from "vitest";
import { lightUp, relight, windowOrder } from "./windows";

const id = "7b1f0c1e-3a54-4d6e-9f0a-2f0f5a1c9d11";
const order = windowOrder(id, 20);
const count = (lights: ReadonlyMap<number, string>) => ({ open: [...lights.values()].filter((glow) => glow === "open").length, late: [...lights.values()].filter((glow) => glow === "late").length });

describe("window places", () => {
  it("uses every window once, the same on every visit, and differently in each block", () => {
    expect(order.toSorted((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, index) => index));
    expect(windowOrder(id, 20)).toEqual(order);
    expect(windowOrder(id.replace("7b", "8c"), 20)).not.toEqual(order);
    expect(order).not.toEqual(order.toSorted((a, b) => a - b));
  });
});

describe("lighting", () => {
  it("lights one window for each issue, red for overdue", () => {
    expect(count(lightUp(order, 5, 2))).toEqual({ open: 3, late: 2 });
    expect(lightUp(order, 0, 0).size).toBe(0);
  });
  it("lights them all when there are more issues than windows", () => {
    expect(count(lightUp(order, 50, 3))).toEqual({ open: 17, late: 3 });
    expect(count(lightUp(order, 50, 30))).toEqual({ open: 0, late: 20 });
  });
});

describe("changes while watching", () => {
  const before = lightUp(order, 5, 2);
  it("a new issue lights one more and moves nothing", () => {
    const { lights, fresh, gone } = relight(before, order, 6, 2);
    expect(fresh).toHaveLength(1);
    expect(gone).toEqual([]);
    for (const [place, glow] of before) expect(lights.get(place)).toBe(glow);
  });
  it("an overdue issue turns red in its own place", () => {
    const { lights, fresh, gone } = relight(before, order, 5, 3);
    expect([fresh, gone]).toEqual([[], []]);
    expect([...lights.keys()].toSorted()).toEqual([...before.keys()].toSorted());
    expect(count(lights)).toEqual({ open: 2, late: 3 });
  });
  it("a fixed red one goes dark, and no other changes colour", () => {
    const { lights, fresh, gone } = relight(before, order, 4, 1);
    expect(gone).toHaveLength(1);
    expect(gone[0].glow).toBe("late");
    expect(fresh).toEqual([]);
    for (const [place, glow] of lights) expect(before.get(place)).toBe(glow);
  });
  it("more time turns a red one amber", () => {
    const { gone, fresh, lights } = relight(before, order, 5, 1);
    expect([fresh, gone]).toEqual([[], []]);
    expect(count(lights)).toEqual({ open: 4, late: 1 });
  });
  it("always ends with the right numbers", () => {
    let lights = before;
    for (const [lit, late] of [[9, 9], [0, 0], [20, 4], [40, 12], [3, 0], [3, 3], [8, 1], [1, 1], [0, 0]]) {
      lights = relight(lights, order, lit, late).lights;
      expect(count(lights)).toEqual(count(lightUp(order, lit, late)));
    }
  });
});
