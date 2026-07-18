/**
 * Coastal Heuristics — pure traffic-curve reshaping from a weather forecast
 * (no I/O; the forecast is handed in already fetched).
 *
 * `engine/demand.ts` classifies a block as "peak" relative to that day's own
 * open-hours mean (`traffic[block] >= peakTrafficRatio * dayMean`) — PRD §6.3,
 * normalized per day on purpose (see PROJECT_ENGINE.md §2). Scaling every
 * block of a day by the same factor would scale the mean by the same factor
 * too, leaving that ratio — and therefore the whole demand grid — unchanged.
 * So instead of multiplying each block's value, this scales its *deviation*
 * from the day's mean:
 *
 *   newValue[block] = dayMean + finalMultiplier * (traffic[block] - dayMean)
 *
 * This preserves the day's mean (the sum of deviations is always zero) but
 * reshapes the curve: a multiplier < 1 flattens it (fewer/smaller blocks
 * cross the peak threshold — less staffing on a rainy day), a multiplier > 1
 * sharpens it (more/bigger peak blocks — more staffing on a hot day). The
 * mean is taken over the store's open blocks only — the same blocks
 * `engine/demand.ts` uses — via `openWindowOf`/`openBlocks` (read-only reuse
 * of `lib/engine/slots.ts`; `lib/engine/` itself is never modified).
 */

import { addDaysUTC, daysBetweenUTC, formatDayDate, formatWeekParam, isoDateToUTC } from "@/lib/dates";
import { openBlocks, openWindowOf } from "@/lib/engine/slots";
import type { EngineStore } from "@/lib/engine/types";
import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";
import type { DailyWeather, WeatherCondition, WeatherModifierResult } from "@/lib/weather/types";

const RAIN_MODIFIER = -0.2;
const HEATWAVE_MODIFIER = 0.25;
const SUNNY_MODIFIER = 0.1;

function baseModifierFor(condition: WeatherCondition): number {
  switch (condition) {
    case "RAIN":
      return RAIN_MODIFIER;
    case "HEATWAVE":
      return HEATWAVE_MODIFIER;
    case "SUNNY":
      return SUNNY_MODIFIER;
    case "CLOUDY":
      return 0;
  }
}

/** Time-decay: a forecast for a day further out is trusted less. */
function confidenceFor(deltaDays: number): number {
  if (deltaDays <= 2) return 1.0;
  if (deltaDays <= 4) return 0.6;
  return 0.2;
}

function confidenceLabel(confidence: number): string {
  if (confidence >= 1) return "High";
  if (confidence >= 0.6) return "Medium";
  return "Low";
}

const CONDITION_LABELS: Record<WeatherCondition, string> = {
  RAIN: "Rain",
  SUNNY: "Sun",
  HEATWAVE: "Heatwave",
  CLOUDY: "Cloudy weather",
};

/**
 * Reshapes `basePattern` day-by-day using `forecast`, `generationDateIso`
 * ("today", for the confidence decay) and `weekStartDateIso` (Monday of the
 * target week). Days with no matching forecast entry, or a neutral
 * condition (CLOUDY), pass through unchanged and produce no log line.
 */
export function applyWeatherModifiers(
  basePattern: TrafficPatternData,
  forecast: DailyWeather[],
  generationDateIso: string,
  weekStartDateIso: string,
  store: EngineStore,
): WeatherModifierResult {
  const forecastByDate = new Map(forecast.map((day) => [day.dateIso, day]));
  const generationDate = isoDateToUTC(generationDateIso);
  const weekStart = isoDateToUTC(weekStartDateIso);
  const blocks = openBlocks(openWindowOf(store));

  const logs: string[] = [];
  const days = basePattern.days.map((row, dayIndex) => {
    if (blocks.length === 0) return row;

    const targetDate = addDaysUTC(weekStart, dayIndex);
    const weather = forecastByDate.get(formatWeekParam(targetDate));
    if (!weather) return row;

    const baseMod = baseModifierFor(weather.condition);
    if (baseMod === 0) return row;

    const confidence = confidenceFor(daysBetweenUTC(generationDate, targetDate));
    const finalMultiplier = 1 + baseMod * confidence;

    const mean = blocks.reduce((sum, block) => sum + row[block], 0) / blocks.length;
    const newRow = row.slice();
    for (const block of blocks) {
      newRow[block] = Math.max(0, mean + finalMultiplier * (row[block] - mean));
    }

    logs.push(
      `🌤️ Adjusted for ${CONDITION_LABELS[weather.condition]} on ${formatDayDate(targetDate)} ` +
        `(${confidenceLabel(confidence)} confidence).`,
    );
    return newRow;
  });

  return { modifiedTraffic: { ...basePattern, days }, logs };
}
