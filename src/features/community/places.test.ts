import { expect, it } from "vitest";
import { arrangePlaces, type PlaceRow } from "./places";

const row = (id: string, parent_id: string | null, kind: PlaceRow["kind"], name: string, sort_order = 0): PlaceRow => ({ id, parent_id, kind, name, sort_order, is_gate: false, qr_token: id });

it("names places the way people say them, in walking order", () => {
  const places = arrangePlaces([
    row("u10", "f", "unit", "410"), row("u2", "f", "unit", "402"), row("f", "b", "floor", "Floor 4", 4), row("gate", null, "common_area", "Main gate", 9),
    row("b", null, "block", "Cedar", 1), row("lobby", "b", "common_area", "Lobby", 50),
  ]);
  expect(places.map((place) => place.label)).toEqual(["Cedar", "Cedar, Floor 4", "Cedar 402", "Cedar 410", "Cedar, Lobby", "Main gate"]);
  expect(places[2]).toMatchObject({ blockId: "b", block: "Cedar", floor: "Floor 4" });
  expect(places[4].floor).toBeNull();
});
