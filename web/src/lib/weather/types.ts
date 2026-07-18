import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";

export type WeatherCondition = "RAIN" | "SUNNY" | "HEATWAVE" | "CLOUDY";

export interface DailyWeather {
  /** "YYYY-MM-DD" calendar date this forecast entry applies to. */
  dateIso: string;
  maxTemp: number;
  condition: WeatherCondition;
}

export interface WeatherFetchResult {
  forecast: DailyWeather[];
  /** True when no WEATHER_API_KEY is configured and the mock fixture was used. */
  mocked: boolean;
}

/**
 * Result of applying a weather forecast to a base traffic pattern.
 *
 * `modifiedTraffic` is a full `TrafficPatternData` (not a raw matrix) so it
 * round-trips directly into `EngineInput.traffic` — mirrors the shape of
 * `applyHolidayTraffic` in `lib/holidays.ts`.
 */
export interface WeatherModifierResult {
  modifiedTraffic: TrafficPatternData;
  /** Human-readable notes surfaced to the manager (Auto-Generate toast). */
  logs: string[];
}
