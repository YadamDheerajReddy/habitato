export type Glow = "open" | "late";
/** Which windows are lit, by window number. */
export type Lights = ReadonlyMap<number, Glow>;

/**
 * The order in which a building's windows light up. It comes from the block's id alone, so
 * windows stay put between visits, and it says nothing about any flat.
 */
export function windowOrder(id: string, total: number): number[] {
  let seed = 2166136261;
  for (let at = 0; at < id.length; at++) seed = Math.imul(seed ^ id.charCodeAt(at), 16777619);
  const next = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
  const order = Array.from({ length: total }, (_, index) => index);
  for (let at = total - 1; at > 0; at--) {
    const other = Math.floor(next() * (at + 1));
    [order[at], order[other]] = [order[other], order[at]];
  }
  return order;
}

/** More issues than windows: light them all, and let the red ones show first. */
const fit = (total: number, lit: number, late: number) => {
  const red = Math.min(late, total);
  return { red, amber: Math.min(Math.max(0, lit - late), total - red) };
};

/** A first look at a building: `lit` windows, of which `late` are red. */
export function lightUp(order: number[], lit: number, late: number): Lights {
  const { red, amber } = fit(order.length, lit, late);
  return new Map(order.slice(0, red + amber).map((place, at) => [place, at < red ? "late" : "open"]));
}

/** The numbers changed while someone was watching: move as few windows as possible. */
export function relight(before: Lights, order: number[], lit: number, late: number): { lights: Lights; fresh: number[]; gone: { window: number; glow: Glow }[] } {
  const want = fit(order.length, lit, late);
  const lights = new Map(before);
  const having = (glow: Glow) => order.filter((place) => lights.get(place) === glow);
  const fresh: number[] = [];
  const gone: { window: number; glow: Glow }[] = [];
  const dim = (place: number) => { gone.push({ window: place, glow: lights.get(place)! }); lights.delete(place); };

  const red = having("late");
  // An open issue that became overdue turns red where it is.
  for (const place of having("open").slice(0, Math.max(0, want.red - red.length))) lights.set(place, "late");
  // A red one that is no longer overdue is either open again, with more time, or fixed.
  let missing = want.amber - having("open").length;
  for (const place of red.slice(want.red)) {
    if (missing-- > 0) lights.set(place, "open");
    else dim(place);
  }
  for (const glow of ["late", "open"] as const) {
    const wanted = glow === "late" ? want.red : want.amber;
    const now = having(glow);
    now.slice(wanted).forEach(dim);
    for (const place of order.filter((item) => !lights.has(item)).slice(0, Math.max(0, wanted - now.length))) { lights.set(place, glow); fresh.push(place); }
  }
  return { lights, fresh, gone };
}
