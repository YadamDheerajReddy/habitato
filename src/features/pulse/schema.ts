import { z } from "zod";

const count = z.int().min(0);
/** What community_pulse answers. The row without a name is everything outside the blocks. */
export const pulseSchema = z.array(z.object({ block_id: z.uuid().nullable(), name: z.string().nullable(), open: count, overdue: count, waiting: count, fixed: count, health: count }));
/** How a block is drawn. Blocks from before drawings were stored get a plain shape. */
export const shapeSchema = z.object({ floors: z.int().min(1).max(60), columns: z.int().min(1).max(40) }).catch({ floors: 4, columns: 4 });

const share = z.object({ on_time: count, of: count });
export const metricsSchema = z.object({
  reported: count, answered: share, fixed: share, median_fix_minutes: z.number().nullable(), fixed_count: count, reopened: count,
  rating: z.object({ average: z.number().nullable(), of: count }),
});
export const trendsSchema = z.object({
  weeks: z.array(share.extend({ start: z.iso.date() })),
  categories: z.array(z.object({ name: z.string(), median_minutes: z.number(), of: count })),
  overdue: z.array(z.object({ number: count, title: z.string(), location_id: z.uuid().nullable(), due_at: z.string(), far_past: z.boolean() })),
  overdue_total: count, overdue_private: count,
});

export const PERIODS = [7, 30, 90] as const;
export const periodSchema = z.coerce.number().pipe(z.literal(PERIODS)).catch(30);
export const homeSchema = z.object({ block: z.uuid().optional().catch(undefined), welcome: z.string().optional().catch(undefined) });

/** One cookie for each choice, kept on this device. */
export const VIEW_COOKIE = "elevation";
export const WOKE_COOKIE = "woke";
export const FINGERPRINTS_URL = "https://github.com/YadamDheerajReddy/habitato/blob/main/ledger/fingerprints.csv";
