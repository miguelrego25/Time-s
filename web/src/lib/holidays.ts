/**
 * Pure holiday-matching and traffic-substitution logic (no Prisma). User
 * decision 2026-07-14: a holiday should raise staffing needs like a weekend
 * day. The engine (`lib/engine/`) has no hardcoded "weekend" rule — peak
 * detection is entirely driven by each day's own TrafficPattern data
 * (PROJECT_ENGINE.md §2) — so reusing the store's Saturday traffic curve for
 * a holiday's calendar date is the only change `generateSchedule` needs to
 * make. `lib/engine/` itself stays untouched.
 */

import { addDaysUTC, DAYS_PER_WEEK, isSameCalendarDayUTC } from "@/lib/dates";
import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";

export interface HolidayRecord {
  /** Calendar date (UTC midnight, date-only). */
  date: Date;
  /** If true, matches this month/day every year regardless of `date`'s year. */
  recurring: boolean;
  /** null = global/national holiday, applies to every store. */
  storeId: string | null;
}

/** True when `date` is a holiday applicable to `storeId` (global or its own). */
export function isHoliday(holidays: HolidayRecord[], date: Date, storeId: string): boolean {
  return holidays.some(
    (h) =>
      (h.storeId === null || h.storeId === storeId) &&
      isSameCalendarDayUTC(date, h.date, { ignoreYear: h.recurring }),
  );
}

/** Day indices (0=Mon..6=Sun) in the week starting at `weekStart` that are holidays. */
export function holidayDayIndexes(
  holidays: HolidayRecord[],
  weekStart: Date,
  storeId: string,
): Set<number> {
  const days = new Set<number>();
  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    if (isHoliday(holidays, addDaysUTC(weekStart, day), storeId)) days.add(day);
  }
  return days;
}

const SATURDAY_INDEX = 5;

/**
 * Reuses the store's Saturday traffic curve for each holiday day. Per-day
 * peak detection (`engine/demand.ts`) reads straight off `traffic.days[day]`,
 * so swapping the row here — before the engine ever sees the input — is
 * enough to make a holiday demand staffing "like a weekend day" without any
 * change inside `lib/engine/`.
 */
export function applyHolidayTraffic(
  traffic: TrafficPatternData,
  holidayDays: Set<number>,
): TrafficPatternData {
  if (holidayDays.size === 0) return traffic;
  return {
    ...traffic,
    days: traffic.days.map((row, day) =>
      holidayDays.has(day) && day !== SATURDAY_INDEX ? traffic.days[SATURDAY_INDEX] : row,
    ),
  };
}
