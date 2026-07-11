/**
 * Per-employee availability mask: a 7×48 grid of blocks the employee may
 * legally be scheduled into.
 *
 * A block is free when the store is open, no AvailabilityConstraint covers
 * it, and the employee has no shift at another store overlapping it (§6.5).
 * Overlaps are evaluated at block granularity and rounded outwards, so a
 * 15-minute appointment blocks the whole half-hour block — conservative on
 * purpose: it can never schedule someone over a real commitment.
 */

import { BLOCK_MINUTES, BLOCKS_PER_DAY, dayIndexOf, minutesIntoDay } from "@/lib/dates";
import { emptyGrid, isOpen, type OpenWindow } from "@/lib/engine/slots";
import type {
  BlockRange,
  CrossStoreInterval,
  EngineEmployee,
  UnavailableInterval,
} from "@/lib/engine/types";

export interface AvailabilityIndex {
  /** userId → [day][block] = true when the employee can work there. */
  free: Map<string, boolean[][]>;
  /** userId → "day:block" → why the block was removed (for the trace). */
  blockedBy: Map<string, Map<string, string>>;
}

export function buildAvailability(
  employees: EngineEmployee[],
  unavailable: UnavailableInterval[],
  crossStoreBusy: CrossStoreInterval[],
  window: OpenWindow,
): AvailabilityIndex {
  const free = new Map<string, boolean[][]>();
  const blockedBy = new Map<string, Map<string, string>>();

  for (const employee of employees) {
    const grid = emptyGrid(false);
    for (let day = 0; day < grid.length; day++) {
      for (let block = 0; block < BLOCKS_PER_DAY; block++) {
        grid[day][block] = isOpen(window, block);
      }
    }
    free.set(employee.id, grid);
    blockedBy.set(employee.id, new Map());
  }

  const block = (userId: string, range: BlockRange, reason: string) => {
    const grid = free.get(userId);
    if (!grid) return; // interval for someone outside this store's roster
    const reasons = blockedBy.get(userId)!;
    for (let b = range.startBlock; b < range.endBlock; b++) {
      if (!grid[range.dayIndex][b]) continue;
      grid[range.dayIndex][b] = false;
      reasons.set(`${range.dayIndex}:${b}`, reason);
    }
  };

  for (const interval of unavailable) {
    block(interval.userId, interval, interval.type.toLowerCase().replace(/_/g, " "));
  }
  for (const interval of crossStoreBusy) {
    block(interval.userId, interval, "working at another store");
  }

  return { free, blockedBy };
}

/**
 * Converts a wall-time interval into the block ranges it occupies within the
 * visible week, clipped to the week and rounded outwards. Ranges spanning
 * several days yield one entry per day.
 */
export function toBlockRanges(weekStart: Date, startsAt: Date, endsAt: Date): BlockRange[] {
  if (endsAt.getTime() <= startsAt.getTime()) return [];

  const ranges: BlockRange[] = [];
  // Work from the last covered instant so an interval ending at midnight
  // belongs to the day it ran through, not to the next one.
  const lastInstant = new Date(endsAt.getTime() - 1);
  const firstDay = dayIndexOf(weekStart, startsAt);
  const lastDay = dayIndexOf(weekStart, lastInstant);

  for (let day = Math.max(0, firstDay); day <= Math.min(6, lastDay); day++) {
    const startBlock =
      day === firstDay ? Math.floor(minutesIntoDay(startsAt) / BLOCK_MINUTES) : 0;
    const endBlock =
      day === lastDay
        ? Math.floor(minutesIntoDay(lastInstant) / BLOCK_MINUTES) + 1
        : BLOCKS_PER_DAY;
    ranges.push({ dayIndex: day, startBlock, endBlock });
  }
  return ranges;
}
