/**
 * Date/time toolkit for the scheduler.
 *
 * Convention: "UTC as wall time". Every persisted DateTime encodes the
 * store-local wall-clock time as if it were UTC — 06:00 at the store is
 * stored as `T06:00:00.000Z`. Construct dates only through `Date.UTC` and
 * read them only through `getUTC*` accessors. This keeps values independent
 * of the host machine's timezone/DST (Node on Windows runs in local time)
 * and matches how Prisma returns `@db.Date` columns (UTC midnight).
 *
 * This module is the only place allowed to build or format dates. The one
 * documented exception to the UTC rule is `todayLocalIsoDate()`, which must
 * use the user's local calendar date to mark the "(Today)" column.
 *
 * Trade-off: timestamps are not real instants. Acceptable for a single-
 * timezone bakery chain; revisit here if multi-timezone stores ever appear.
 */

import type { Locale } from "@/lib/i18n/locales";
import type { ScheduleDay } from "@/lib/types";

export const BLOCK_MINUTES = 30;
export const BLOCKS_PER_DAY = 48;
export const DAYS_PER_WEEK = 7;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

/**
 * Locale-specific day/month labels and clock convention. pt-PT uses the
 * 24h clock (not 12h AM/PM) and "day month" ordering (not "month day") —
 * everything else in this module stays UTC-as-wall-time regardless of
 * `locale` (see module header); `locale` only ever changes how a value is
 * *displayed*, never how it's constructed/read.
 */
const DAY_LABELS: Record<Locale, readonly string[]> = {
  en: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  "pt-PT": ["SEG", "TER", "QUA", "QUI", "SEX", "SÁB", "DOM"],
};
const WEEKDAY_LABELS: Record<Locale, readonly string[]> = {
  en: ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
  "pt-PT": ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"],
};
const MONTH_LABELS: Record<Locale, readonly string[]> = {
  en: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"],
  "pt-PT": ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"],
};

/** Monday 00:00 (UTC wall time) of the week containing `date`. */
export function mondayOfUTC(date: Date): Date {
  const dayOfWeek = date.getUTCDay(); // 0 = Sunday … 6 = Saturday
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) -
      daysSinceMonday * MS_PER_DAY,
  );
}

/**
 * The user's local calendar date as "YYYY-MM-DD".
 * Documented exception: uses local accessors on purpose (see module header).
 */
export function todayLocalIsoDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Monday of the current week, derived from the user's local calendar date. */
export function mondayOfCurrentWeek(): Date {
  return mondayOfUTC(isoDateToUTC(todayLocalIsoDate()));
}

/** "YYYY-MM-DD" → UTC-midnight Date. Assumes a valid ISO date string. */
export function isoDateToUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysUTC(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

/** Whole days between two UTC-midnight dates (b − a), signed. */
export function daysBetweenUTC(a: Date, b: Date): number {
  return Math.round((b.getTime() - a.getTime()) / MS_PER_DAY);
}

/**
 * True when `a` and `b` fall on the same calendar day (wall time). With
 * `ignoreYear`, compares month/day only — for annually-recurring holidays
 * whose year doesn't matter.
 */
export function isSameCalendarDayUTC(a: Date, b: Date, options?: { ignoreYear?: boolean }): boolean {
  if (a.getUTCMonth() !== b.getUTCMonth() || a.getUTCDate() !== b.getUTCDate()) return false;
  return options?.ignoreYear === true || a.getUTCFullYear() === b.getUTCFullYear();
}

/**
 * Parses the `?week=` search param. Accepts "YYYY-MM-DD", snaps any
 * mid-week date to its Monday; returns null for anything invalid.
 */
export function parseWeekParam(param: string | undefined): Date | null {
  if (!param || !/^\d{4}-\d{2}-\d{2}$/.test(param)) return null;
  const date = isoDateToUTC(param);
  if (Number.isNaN(date.getTime())) return null;
  return mondayOfUTC(date);
}

/** UTC-midnight Date → "YYYY-MM-DD" (for URLs and lookups). */
export function formatWeekParam(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** "HH:mm" → minutes since midnight (e.g. "06:30" → 390). */
export function parseHHmm(value: string): number {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

/** Exact wall-time Date for `minutes` past midnight on week day `dayIndex`. */
export function dateAtMinutes(weekStart: Date, dayIndex: number, minutes: number): Date {
  return new Date(weekStart.getTime() + dayIndex * MS_PER_DAY + minutes * MS_PER_MINUTE);
}

/** Exact wall-time Date for the start of 30-min block `blockIndex` (0–47). */
export function dateAtBlock(weekStart: Date, dayIndex: number, blockIndex: number): Date {
  return dateAtMinutes(weekStart, dayIndex, blockIndex * BLOCK_MINUTES);
}

/** 0-based day offset of `date` from `weekStart` (may fall outside 0–6). */
export function dayIndexOf(weekStart: Date, date: Date): number {
  return Math.floor((date.getTime() - weekStart.getTime()) / MS_PER_DAY);
}

/** Minutes past midnight (wall time) of `date`. */
export function minutesIntoDay(date: Date): number {
  return date.getUTCHours() * 60 + date.getUTCMinutes();
}

/** Inclusive start block (0–47) at which `date` falls within its day. */
export function startBlockOf(date: Date): number {
  return Math.floor(minutesIntoDay(date) / BLOCK_MINUTES);
}

/**
 * Exclusive end block (1–48) of a shift ending at `end` whose start lies on
 * day `startDay`. A shift ending exactly at midnight, or spilling into the
 * next day, clamps to 48 — matching the block math the engine validator uses.
 */
export function endBlockOf(weekStart: Date, end: Date, startDay: number): number {
  const endMinutes = minutesIntoDay(end);
  if (endMinutes === 0 || dayIndexOf(weekStart, end) > startDay) return BLOCKS_PER_DAY;
  return Math.ceil(endMinutes / BLOCK_MINUTES);
}

/** Duration between two instants, in (possibly fractional) hours. */
export function durationHours(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / MS_PER_HOUR;
}

/** "6:00 AM", "12:30 PM" (en) — "18:00" (pt-PT, 24h clock). */
export function formatTime12h(date: Date, locale: Locale = "en"): string {
  const hours24 = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  if (locale === "pt-PT") {
    return `${String(hours24).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }
  const period = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

/** "6:00 AM - 2:00 PM" (en) / "18:00 - 22:00" (pt-PT). */
export function formatShiftRange(start: Date, end: Date, locale: Locale = "en"): string {
  return `${formatTime12h(start, locale)} - ${formatTime12h(end, locale)}`;
}

/**
 * "6:00 AM" from minutes-past-midnight (0–1440). The Date-free counterpart of
 * `formatTime12h`, for client-side previews (the manual shift editor) where
 * only a minute offset is in hand. Kept byte-for-byte equal to `formatTime12h`
 * so an optimistic card matches the server-rendered one.
 */
export function formatMinutes12h(minutes: number, locale: Locale = "en"): string {
  const hours24 = Math.floor(minutes / 60) % 24;
  const mins = minutes % 60;
  if (locale === "pt-PT") {
    return `${String(hours24).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
  }
  const period = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(mins).padStart(2, "0")} ${period}`;
}

/** "7:00 AM - 3:00 PM" from start/end minutes-past-midnight. */
export function formatMinutesRange(
  startMinutes: number,
  endMinutes: number,
  locale: Locale = "en",
): string {
  return `${formatMinutes12h(startMinutes, locale)} - ${formatMinutes12h(endMinutes, locale)}`;
}

/** minutes-past-midnight → "HH:mm", the value shape an <input type="time"> wants. */
export function minutesToHHmm(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "Mon, Jul 6" (en) / "Seg, 6 Jul" (pt-PT) — weekday + date, for notification emails. */
export function formatDayDate(date: Date, locale: Locale = "en"): string {
  const weekday = WEEKDAY_LABELS[locale][(date.getUTCDay() + 6) % 7];
  const month = MONTH_LABELS[locale][date.getUTCMonth()];
  const day = date.getUTCDate();
  return locale === "pt-PT" ? `${weekday}, ${day} ${month}` : `${weekday}, ${month} ${day}`;
}

/** "Jul 6 - Jul 12" (en) / "6 Jul - 12 Jul" (pt-PT) — toolbar label for the visible week. */
export function formatWeekLabel(weekStart: Date, locale: Locale = "en"): string {
  const weekEnd = addDaysUTC(weekStart, DAYS_PER_WEEK - 1);
  const label = (date: Date) => {
    const month = MONTH_LABELS[locale][date.getUTCMonth()];
    const day = date.getUTCDate();
    return locale === "pt-PT" ? `${day} ${month}` : `${month} ${day}`;
  };
  return `${label(weekStart)} - ${label(weekEnd)}`;
}

/** The seven column headers for the schedule grid. */
export function buildScheduleDays(
  weekStart: Date,
  todayIso: string,
  locale: Locale = "en",
): ScheduleDay[] {
  return DAY_LABELS[locale].map((label, index) => {
    const day = addDaysUTC(weekStart, index);
    return {
      label: `${label} ${day.getUTCDate()}`,
      isToday: formatWeekParam(day) === todayIso,
      isWeekend: index >= 5,
    };
  });
}
