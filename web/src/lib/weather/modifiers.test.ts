import { describe, expect, it } from "vitest";

import { buildDemand } from "@/lib/engine/demand";
import { openBlocks, openWindowOf } from "@/lib/engine/slots";
import type { EngineStore } from "@/lib/engine/types";
import { trafficPatternDataSchema, type TrafficPatternData } from "@/lib/validation/traffic-pattern";
import { applyWeatherModifiers } from "@/lib/weather/modifiers";
import type { DailyWeather } from "@/lib/weather/types";

// All dates are ISO strings built through lib/dates.ts internally; the
// fixtures below only ever pass "YYYY-MM-DD" literals, per the UTC-as-wall-time
// convention (see dates.test.ts for the underlying arithmetic).

const WEEK_START_ISO = "2026-07-06"; // Mon
const TODAY_ISO = "2026-07-06"; // generation happens on the Monday itself

const STORE: EngineStore = {
  id: "store-test",
  openTime: "06:00",
  closeTime: "20:00",
  minStaffCapacity: 1,
  peakStaffCapacity: 2,
  peakTrafficRatio: 1.5,
  minShiftMinutes: 240,
};
const WINDOW = openWindowOf(STORE);
const OPEN_BLOCKS = openBlocks(WINDOW); // blocks 12..39 for a 06:00-20:00 store

function flatRow(value: number): number[] {
  return new Array(48).fill(value);
}

/** First 4 open blocks sit just BELOW the peak threshold; the rest sit below the mean. */
function borderlineRow(): number[] {
  const row = flatRow(0);
  OPEN_BLOCKS.forEach((block, i) => {
    row[block] = i < 4 ? 8 : 5;
  });
  return row;
}

/** First 4 open blocks sit just ABOVE the peak threshold (an existing peak). */
function peakyRow(): number[] {
  const row = flatRow(0);
  OPEN_BLOCKS.forEach((block, i) => {
    row[block] = i < 4 ? 9 : 5;
  });
  return row;
}

function traffic(rows: Partial<Record<number, number[]>>): TrafficPatternData {
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => rows[d] ?? flatRow(10));
  return trafficPatternDataSchema.parse({ version: 1, unit: "customers_per_half_hour", days });
}

function weather(dateIso: string, overrides: Partial<DailyWeather> = {}): DailyWeather {
  return { dateIso, maxTemp: 22, condition: "CLOUDY", ...overrides };
}

const meanOf = (row: number[]) =>
  OPEN_BLOCKS.reduce((sum, b) => sum + row[b], 0) / OPEN_BLOCKS.length;

describe("applyWeatherModifiers", () => {
  it("leaves a day unchanged when no forecast entry matches its date", () => {
    const pattern = traffic({ 1: borderlineRow() });
    const result = applyWeatherModifiers(pattern, [], TODAY_ISO, WEEK_START_ISO, STORE);
    expect(result.modifiedTraffic.days[1]).toEqual(pattern.days[1]);
    expect(result.logs).toEqual([]);
  });

  it("leaves a CLOUDY day unchanged (neutral modifier)", () => {
    const pattern = traffic({ 1: borderlineRow() });
    const forecast = [weather("2026-07-07", { condition: "CLOUDY" })]; // Tue
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);
    expect(result.modifiedTraffic.days[1]).toEqual(pattern.days[1]);
    expect(result.logs).toEqual([]);
  });

  it("preserves the day's open-hours mean while reshaping its curve", () => {
    const pattern = traffic({ 1: borderlineRow() });
    const forecast = [weather("2026-07-07", { condition: "HEATWAVE", maxTemp: 33 })];
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);

    expect(meanOf(result.modifiedTraffic.days[1])).toBeCloseTo(meanOf(pattern.days[1]), 6);
    expect(result.modifiedTraffic.days[1]).not.toEqual(pattern.days[1]); // shape changed even though the mean didn't
  });

  it("clamps a would-be-negative value to zero on a sharp heatwave day", () => {
    const row = flatRow(0);
    OPEN_BLOCKS.forEach((block, i) => {
      row[block] = i === 0 ? 0 : 20; // one block sits far below the day's mean
    });
    const pattern = traffic({ 1: row });
    const forecast = [weather("2026-07-07", { condition: "HEATWAVE", maxTemp: 35 })];
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);
    expect(result.modifiedTraffic.days[1][OPEN_BLOCKS[0]]).toBe(0);
  });

  it("decays confidence the further a day sits from the generation date", () => {
    const pattern = traffic({
      2: borderlineRow(), // Wed, deltaDays=2 -> High
      3: borderlineRow(), // Thu, deltaDays=3 -> Medium
      5: borderlineRow(), // Sat, deltaDays=5 -> Low
    });
    const forecast = [
      weather("2026-07-08", { condition: "HEATWAVE", maxTemp: 33 }), // Wed
      weather("2026-07-09", { condition: "HEATWAVE", maxTemp: 33 }), // Thu
      weather("2026-07-11", { condition: "HEATWAVE", maxTemp: 33 }), // Sat
    ];
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);

    expect(result.logs.find((l) => l.includes("Jul 8"))).toMatch(/High confidence/);
    expect(result.logs.find((l) => l.includes("Jul 9"))).toMatch(/Medium confidence/);
    expect(result.logs.find((l) => l.includes("Jul 11"))).toMatch(/Low confidence/);
  });
});

describe("applyWeatherModifiers x engine/demand.ts (peak reclassification)", () => {
  it("sharpens the curve on a heatwave day enough to flip a borderline block into peak", () => {
    const pattern = traffic({ 1: borderlineRow() });
    const before = buildDemand(pattern, WINDOW, STORE);
    expect(before.isPeak[1].slice(12, 16)).toEqual([false, false, false, false]);

    const forecast = [weather("2026-07-07", { condition: "HEATWAVE", maxTemp: 33 })];
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);
    const after = buildDemand(result.modifiedTraffic, WINDOW, STORE);
    expect(after.isPeak[1].slice(12, 16)).toEqual([true, true, true, true]);
  });

  it("flattens the curve on a rainy day, removing an existing peak", () => {
    const pattern = traffic({ 1: peakyRow() });
    const before = buildDemand(pattern, WINDOW, STORE);
    expect(before.isPeak[1].slice(12, 16)).toEqual([true, true, true, true]);

    const forecast = [weather("2026-07-07", { condition: "RAIN" })];
    const result = applyWeatherModifiers(pattern, forecast, TODAY_ISO, WEEK_START_ISO, STORE);
    const after = buildDemand(result.modifiedTraffic, WINDOW, STORE);
    expect(after.isPeak[1].slice(12, 16)).toEqual([false, false, false, false]);
  });
});
