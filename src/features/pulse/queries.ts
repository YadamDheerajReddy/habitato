import "server-only";
import type { LitBlock } from "@/components/elevation/elevation";
import type { Place } from "@/features/community/places";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/server";
import { metricsSchema, pulseSchema, shapeSchema, trendsSchema } from "./schema";

/** The buildings and their windows. Places outside every block share a small building of their own, so nothing is left out. */
export async function getPulse(community: string, places: Place[]): Promise<LitBlock[]> {
  const supabase = await createClient();
  const [pulse, shapes] = await Promise.all([
    supabase.rpc("community_pulse", { p_community: community }, { get: true }),
    supabase.from("locations").select("id, map_shape").eq("community_id", community).eq("kind", "block"),
  ]);
  if (pulse.error || shapes.error) throw new Error("Could not read the building");
  const rows = pulseSchema.parse(pulse.data);
  const shape = new Map(shapes.data.map((row) => [row.id, shapeSchema.parse(row.map_shape)]));
  const blocks = rows.flatMap(({ block_id, name, ...counts }) => (block_id ? [{ id: block_id, name: name ?? "", ...(shape.get(block_id) ?? shapeSchema.parse(null)), ...counts }] : []));
  const outside = rows.find((row) => !row.block_id);
  if (!outside && !places.some((place) => place.parent_id === null && place.kind !== "block")) return blocks;
  const { open, overdue, waiting, fixed, health } = outside ?? { open: 0, overdue: 0, waiting: 0, fixed: 0, health: 100 };
  return [...blocks, { id: community, name: t("elevation.shared"), floors: 2, columns: 6, open, overdue, waiting, fixed, health }];
}

export async function getTransparency(community: string, days: number) {
  const supabase = await createClient();
  const [metrics, trends, anchor] = await Promise.all([
    supabase.rpc("community_metrics", { p_community: community, p_days: days }, { get: true }),
    supabase.rpc("community_trends", { p_community: community, p_days: days }, { get: true }),
    supabase.from("ledger_anchors").select("as_of, root_hash, event_count").eq("community_id", community).order("as_of", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (metrics.error || trends.error || anchor.error) throw new Error("Could not read the numbers");
  return { metrics: metricsSchema.parse(metrics.data), trends: trendsSchema.parse(trends.data), anchor: anchor.data };
}
