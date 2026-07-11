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

import type { ScheduleDay } from "@/lib/types";

export const BLOCK_MINUTES = 30;
export const BLOCKS_PER_DAY = 48;
export const DAYS_PER_WEEK = 7;
export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

const DAY_LABELS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"] as const;
const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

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

/** Duration between two instants, in (possibly fractional) hours. */
export function durationHours(start: Date, end: Date): number {
  return (end.getTime() - start.getTime()) / MS_PER_HOUR;
}

/** "6:00 AM", "12:30 PM" — 12-hour wall-time clock. */
export function formatTime12h(date: Date): string {
  const hours24 = date.getUTCHours();
  const minutes = date.getUTCMinutes();
  const period = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${period}`;
}

/** "6:00 AM - 2:00 PM" — matches the shift-card format from the prototype. */
export function formatShiftRange(start: Date, end: Date): string {
  return `${formatTime12h(start)} - ${formatTime12h(end)}`;
}

/** "Jul 6 - Jul 12" — toolbar label for the visible week. */
export function formatWeekLabel(weekStart: Date): string {
  const weekEnd = addDaysUTC(weekStart, DAYS_PER_WEEK - 1);
  const startLabel = `${MONTH_LABELS[weekStart.getUTCMonth()]} ${weekStart.getUTCDate()}`;
  const endLabel = `${MONTH_LABELS[weekEnd.getUTCMonth()]} ${weekEnd.getUTCDate()}`;
  return `${startLabel} - ${endLabel}`;
}

/** The seven column headers for the schedule grid. */
export function buildScheduleDays(weekStart: Date, todayIso: string): ScheduleDay[] {
  return DAY_LABELS.map((label, index) => {
    const day = addDaysUTC(weekStart, index);
    return {
      label: `${label} ${day.getUTCDate()}`,
      isToday: formatWeekParam(day) === todayIso,
      isWeekend: index >= 5,
    };
  });
}
