/**
 * Pure detector for the one rule the shared engine validator does not cover:
 * more than 2 shifts on a single day for one employee (§6.2, "max 2 store
 * visits/day"). The engine enforces this *structurally* — it never generates a
 * 3rd shift — so its validator never needed the check. A manual create/edit
 * (Phase 4) can create it, so we detect it here, outside the off-limits engine,
 * and merge the result into the view in lib/schedule-view.ts.
 *
 * "UTC as wall time" convention applies (see lib/dates.ts).
 */

import { dayIndexOf } from "@/lib/dates";

/** Max shifts (store visits) one employee may have on a single day (§6.2). */
export const MAX_SHIFTS_PER_DAY = 2;

export interface DailyShiftRow {
  id: string;
  userId: string | null;
  startsAt: Date;
}

/**
 * Returns, for every shift that sits on an over-full employee-day (> 2 shifts),
 * the total shift count on that day. Keyed by shift id. Every shift of an
 * offending day is included, so the whole day reads as violating on the canvas.
 * Gap rows (`userId === null`) are ignored — a gap is demand, not a visit.
 */
export function findExcessDailyShifts(
  weekStart: Date,
  shifts: DailyShiftRow[],
): Map<string, number> {
  const byUserDay = new Map<string, DailyShiftRow[]>();
  for (const shift of shifts) {
    if (shift.userId === null) continue;
    const day = dayIndexOf(weekStart, shift.startsAt);
    const key = `${shift.userId}:${day}`;
    const list = byUserDay.get(key) ?? [];
    list.push(shift);
    byUserDay.set(key, list);
  }

  const excess = new Map<string, number>();
  for (const list of byUserDay.values()) {
    if (list.length <= MAX_SHIFTS_PER_DAY) continue;
    for (const shift of list) excess.set(shift.id, list.length);
  }
  return excess;
}
