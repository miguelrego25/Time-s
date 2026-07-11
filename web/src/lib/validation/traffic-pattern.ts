import { z } from "zod";

// Relative import (not "@/lib/…"): this module is also loaded by prisma/seed.ts
// under tsx, which does not resolve the tsconfig path alias.
import { BLOCKS_PER_DAY, DAYS_PER_WEEK } from "../dates";

/**
 * Canonical shape of `TrafficPattern.data` (PRD §6.3): customer counts in
 * 30-minute blocks, 7 days × 48 blocks. `days[0]` is Monday (matching the
 * UI's dayIndex and `Schedule.weekStart`); `days[d][b]` covers the half hour
 * starting at `b * 30` minutes past midnight.
 *
 * The payload is store-agnostic: closed-hours blocks are simply ignored by
 * the engine, and peak detection is relative (vs. the day's mean), so
 * ingested data needs no normalization. `version` keeps the future ingestion
 * endpoint (PRD §7) forward-compatible.
 */
export const trafficPatternDataSchema = z.object({
  version: z.literal(1),
  unit: z.literal("customers_per_half_hour"),
  days: z
    .array(z.array(z.number().finite().nonnegative()).length(BLOCKS_PER_DAY))
    .length(DAYS_PER_WEEK),
});

export type TrafficPatternData = z.infer<typeof trafficPatternDataSchema>;

/**
 * Resilient parse for data read back from the DB: an invalid payload is
 * logged and treated as "no traffic data" (engine falls back to base
 * staffing) instead of breaking the page or the generator.
 */
export function parseTrafficPattern(data: unknown): TrafficPatternData | null {
  const result = trafficPatternDataSchema.safeParse(data);
  if (!result.success) {
    console.warn(
      "[traffic-pattern] Ignoring invalid TrafficPattern.data payload:",
      result.error.issues.slice(0, 3),
    );
    return null;
  }
  return result.data;
}
