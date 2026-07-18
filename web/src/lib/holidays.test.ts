import { describe, expect, it } from "vitest";

import { applyHolidayTraffic, holidayDayIndexes, isHoliday, type HolidayRecord } from "@/lib/holidays";
import { trafficPatternDataSchema, type TrafficPatternData } from "@/lib/validation/traffic-pattern";

// All dates built with Date.UTC, per the UTC-as-wall-time convention.

const WEEK_START = new Date(Date.UTC(2026, 6, 6)); // Mon 2026-07-06
const DOWNTOWN = "store-downtown";
const WESTSIDE = "store-westside";

function dayRow(value: number): number[] {
  return new Array(48).fill(value);
}

function traffic(overrides: Partial<Record<number, number>>): TrafficPatternData {
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => dayRow(overrides[d] ?? 10));
  return trafficPatternDataSchema.parse({ version: 1, unit: "customers_per_half_hour", days });
}

describe("isHoliday", () => {
  it("matches a global (storeId: null) holiday for any store", () => {
    const holidays: HolidayRecord[] = [
      { date: new Date(Date.UTC(2026, 6, 8)), recurring: false, storeId: null }, // Wed
    ];
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 6, 8)), DOWNTOWN)).toBe(true);
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 6, 8)), WESTSIDE)).toBe(true);
  });

  it("only matches a store-specific holiday for its own store", () => {
    const holidays: HolidayRecord[] = [
      { date: new Date(Date.UTC(2026, 6, 8)), recurring: false, storeId: DOWNTOWN },
    ];
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 6, 8)), DOWNTOWN)).toBe(true);
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 6, 8)), WESTSIDE)).toBe(false);
  });

  it("recurring holidays ignore the stored year", () => {
    const holidays: HolidayRecord[] = [
      { date: new Date(Date.UTC(2019, 11, 25)), recurring: true, storeId: null },
    ];
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 11, 25)), DOWNTOWN)).toBe(true);
    expect(isHoliday(holidays, new Date(Date.UTC(2026, 11, 24)), DOWNTOWN)).toBe(false);
  });

  it("non-recurring holidays require an exact date match", () => {
    const holidays: HolidayRecord[] = [
      { date: new Date(Date.UTC(2026, 8, 21)), recurring: false, storeId: null },
    ];
    expect(isHoliday(holidays, new Date(Date.UTC(2027, 8, 21)), DOWNTOWN)).toBe(false);
  });
});

describe("holidayDayIndexes", () => {
  it("returns the day indices within the week that are holidays", () => {
    const holidays: HolidayRecord[] = [
      { date: new Date(Date.UTC(2026, 6, 8)), recurring: false, storeId: null }, // Wed = index 2
      { date: new Date(Date.UTC(2026, 6, 11)), recurring: false, storeId: DOWNTOWN }, // Sat = index 5
    ];
    expect(holidayDayIndexes(holidays, WEEK_START, DOWNTOWN)).toEqual(new Set([2, 5]));
    expect(holidayDayIndexes(holidays, WEEK_START, WESTSIDE)).toEqual(new Set([2]));
  });

  it("returns an empty set when nothing in the week is a holiday", () => {
    expect(holidayDayIndexes([], WEEK_START, DOWNTOWN)).toEqual(new Set());
  });
});

describe("applyHolidayTraffic", () => {
  it("swaps a holiday day's traffic row for Saturday's", () => {
    const pattern = traffic({ 2: 20, 5: 99 }); // Wed = 20, Sat = 99
    const result = applyHolidayTraffic(pattern, new Set([2]));
    expect(result.days[2]).toEqual(pattern.days[5]); // Wed now looks like Saturday
    expect(result.days[0]).toEqual(pattern.days[0]); // untouched days unchanged
    expect(result.days[5]).toEqual(pattern.days[5]); // Saturday itself unchanged
  });

  it("is a no-op when no day is a holiday", () => {
    const pattern = traffic({});
    expect(applyHolidayTraffic(pattern, new Set())).toBe(pattern);
  });

  it("leaves Saturday itself unchanged even if flagged as a holiday", () => {
    const pattern = traffic({ 5: 99 });
    const result = applyHolidayTraffic(pattern, new Set([5]));
    expect(result.days[5]).toEqual(pattern.days[5]);
  });
});
