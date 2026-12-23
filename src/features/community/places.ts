import type { Enums } from "@/lib/supabase/database.types";

export type PlaceRow = {
  id: string; parent_id: string | null; kind: Enums<"location_kind">; name: string; sort_order: number; is_gate: boolean; qr_token: string;
};
export type Place = PlaceRow & { label: string; blockId: string | null; block: string | null; floor: string | null };

const byOrder = (a: PlaceRow, b: PlaceRow) => a.sort_order - b.sort_order || a.name.localeCompare(b.name, "en", { numeric: true });

/** Puts every place in walking order, and names it the way people say it: "Cedar 402", "Cedar, Floor 4". */
export function arrangePlaces(rows: PlaceRow[]): Place[] {
  const children = Map.groupBy(rows, (row) => row.parent_id);
  const walk = (parent: string | null, inside: { blockId: string | null; block: string | null; floor: string | null }): Place[] =>
    (children.get(parent) ?? []).toSorted(byOrder).flatMap((row) => {
      const here = row.kind === "block" ? { blockId: row.id, block: row.name, floor: null } : { ...inside, floor: row.kind === "floor" ? row.name : inside.floor };
      const label = row.kind === "block" || !inside.block ? row.name : `${inside.block}${row.kind === "unit" ? " " : ", "}${row.name}`;
      return [{ ...row, ...here, label }, ...walk(row.id, here)];
    });
  return walk(null, { blockId: null, block: null, floor: null });
}
