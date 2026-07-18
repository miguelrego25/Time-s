/**
 * Weather forecast client (Coastal Heuristics) — server-only.
 *
 * V1 scope: no real provider is wired in yet. `fetchWeeklyWeather` always
 * returns a deterministic mock fixture — deliberately not `Math.random()`,
 * so a given week always produces the same forecast and the same
 * Auto-Generate toast, which matters for manual QA and screenshots.
 *
 * `WEATHER_API_KEY` is reserved in `.env` for a future OpenWeatherMap
 * (5 Day / 3 Hour Forecast) integration — see the TODO below for the seam.
 * Only ever imported by server code (app/actions.ts).
 */

import { addDaysUTC, formatWeekParam, isoDateToUTC } from "@/lib/dates";
import type { DailyWeather, WeatherFetchResult } from "@/lib/weather/types";

/** Fixed demo scenario: 1 heatwave, 2 rainy days, matching the product brief. */
const MOCK_CONDITIONS: DailyWeather["condition"][] = [
  "CLOUDY", // Mon
  "HEATWAVE", // Tue
  "CLOUDY", // Wed
  "RAIN", // Thu
  "RAIN", // Fri
  "SUNNY", // Sat
  "CLOUDY", // Sun
];
const MOCK_TEMPS = [22, 33, 23, 18, 17, 24, 21];

function mockWeeklyForecast(weekStartIso: string): DailyWeather[] {
  const weekStart = isoDateToUTC(weekStartIso);
  return MOCK_CONDITIONS.map((condition, dayIndex) => ({
    dateIso: formatWeekParam(addDaysUTC(weekStart, dayIndex)),
    maxTemp: MOCK_TEMPS[dayIndex],
    condition,
  }));
}

/**
 * Returns the 7-day forecast (Monday..Sunday) for the week starting
 * `weekStartIso`. TODO(weather): when a real provider is added, branch here
 * on `process.env.WEATHER_API_KEY` and call OpenWeatherMap instead of the
 * mock — keep the same return shape so no caller needs to change.
 */
export async function fetchWeeklyWeather(weekStartIso: string): Promise<WeatherFetchResult> {
  const apiKey = process.env.WEATHER_API_KEY;
  if (!apiKey) {
    console.info(
      `[weather] MOCK — no WEATHER_API_KEY set. Using the demo forecast for week of ${weekStartIso}.`,
    );
  }
  return { forecast: mockWeeklyForecast(weekStartIso), mocked: true };
}
