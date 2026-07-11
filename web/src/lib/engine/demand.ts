/**
 * Required staffing capacity per block, derived from the store's traffic
 * pattern (PRD §6.3).
 *
 * Peak detection is normalized **per day**, not per week: weekends carry a
 * much higher overall volume than weekdays, so a week-wide mean would flag
 * every weekend block as a peak while hiding the weekday morning rush. A
 * block is a peak when its traffic reaches `peakTrafficRatio ×` the mean of
 * that day's open-hours blocks.
 */

import { DAYS_PER_WEEK } from "@/lib/dates";
import { emptyGrid, openBlocks, type OpenWindow } from "@/lib/engine/slots";
import type { EngineStore } from "@/lib/engine/types";
import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";

export interface DemandGrid {
  /** Required capacity per block; 0 outside opening hours. */
  required: number[][];
  isPeak: boolean[][];
  /** Raw traffic per block, or null when no pattern was supplied. */
  traffic: number[][] | null;
  warnings: string[];
}

export function buildDemand(
  traffic: TrafficPatternData | null,
  window: OpenWindow,
  store: EngineStore,
): DemandGrid {
  const required = emptyGrid(0);
  const isPeak = emptyGrid(false);
  const warnings: string[] = [];
  const blocks = openBlocks(window);

  if (blocks.length === 0) {
    warnings.push(`Store ${store.id} has an empty opening window — nothing to schedule.`);
    return { required, isPeak, traffic: null, warnings };
  }

  if (!traffic) {
    warnings.push(
      "No active traffic pattern for this store — every open block uses base staffing.",
    );
    for (let day = 0; day < DAYS_PER_WEEK; day++) {
      for (const block of blocks) required[day][block] = store.minStaffCapacity;
    }
    return { required, isPeak, traffic: null, warnings };
  }

  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    const values = blocks.map((block) => traffic.days[day][block]);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    // A day with no recorded traffic has no peaks — never a mean of 0 divisor.
    const threshold = mean > 0 ? store.peakTrafficRatio * mean : Number.POSITIVE_INFINITY;
    if (mean <= 0) {
      warnings.push(`Day ${day} has no traffic data — using base staffing all day.`);
    }
    for (const block of blocks) {
      const peak = traffic.days[day][block] >= threshold;
      isPeak[day][block] = peak;
      required[day][block] = peak ? store.peakStaffCapacity : store.minStaffCapacity;
    }
  }

  return {
    required,
    isPeak,
    traffic: traffic.days.map((day) => [...day]),
    warnings,
  };
}

/** Total capacity the week demands, used for the coverage statistic. */
export function totalRequired(demand: DemandGrid): number {
  return demand.required.reduce(
    (sum, day) => sum + day.reduce((daySum, value) => daySum + value, 0),
    0,
  );
}
