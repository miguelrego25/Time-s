/**
 * Hours bank — pure math, no I/O (the Prisma queries live in hours-data.ts,
 * mirroring the schedule-data/schedule-view split).
 *
 * Semantics (user request 2026-07-14, "banco de horas"):
 *  - Only PUBLISHED schedules count; a DRAFT is not a commitment and an
 *    employee cannot even see it.
 *  - A week's worked hours sum the user's published shifts across ALL stores,
 *    so borrowed cross-store work (§6.5) credits the person who did it.
 *  - A week owes `weeklyContractHours` only when the user's HOME store
 *    published a schedule for it — a week the store never published creates
 *    neither debt nor credit.
 *  - The current week is shown "in progress" and stays out of the confirmed
 *    balance until it ends; future published weeks are not part of the bank
 *    (nothing has been worked yet).
 *
 * Like conflicts, none of this is persisted — it is recomputed on every read
 * from the shifts, so manual edits and republications can never desync a
 * stored ledger.
 */

import { durationHours, formatWeekLabel, formatWeekParam, isoDateToUTC } from "@/lib/dates";
import type { Locale } from "@/lib/i18n/locales";
import type { HoursBankTotals, HoursBankWeek } from "@/lib/types";

/** The shift fields the bank needs (already scoped to one user by the caller). */
export interface BankShift {
  startsAt: Date;
  endsAt: Date;
  /** Monday of the PUBLISHED schedule week this shift belongs to. */
  weekStart: Date;
}

/** A (store, week) pair with a PUBLISHED schedule. */
export interface PublishedWeek {
  storeId: string;
  weekStart: Date;
}

export interface BuildHoursBankInput {
  homeStoreId: string | null;
  weeklyContractHours: number;
  shifts: BankShift[];
  /** Published weeks of ALL stores (drives the "contract owed" side). */
  publishedWeeks: PublishedWeek[];
  /** Monday of the current week — everything after it is ignored. */
  currentMonday: Date;
  /** Display locale for `weekLabel` (lib/dates.ts::formatWeekLabel). */
  locale?: Locale;
}

/** Kills float noise from summing durations (blocks are 0.5h, but be safe). */
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Builds the per-week ledger, newest week first. A week appears when the home
 * store published it (contract owed) OR the user worked published shifts in it
 * (e.g. borrowed by another store in a week their own store never published).
 */
export function buildHoursBankWeeks(input: BuildHoursBankInput): HoursBankWeek[] {
  const currentParam = formatWeekParam(input.currentMonday);

  const workedByWeek = new Map<string, number>();
  for (const shift of input.shifts) {
    const param = formatWeekParam(shift.weekStart);
    if (param > currentParam) continue; // future published week: not yet worked
    workedByWeek.set(
      param,
      (workedByWeek.get(param) ?? 0) + durationHours(shift.startsAt, shift.endsAt),
    );
  }

  const owedWeeks = new Set<string>();
  if (input.homeStoreId !== null) {
    for (const week of input.publishedWeeks) {
      if (week.storeId !== input.homeStoreId) continue;
      const param = formatWeekParam(week.weekStart);
      if (param <= currentParam) owedWeeks.add(param);
    }
  }

  const allParams = new Set<string>([...workedByWeek.keys(), ...owedWeeks]);
  return [...allParams]
    .sort((a, b) => (a < b ? 1 : -1))
    .map((param) => {
      const workedHours = round2(workedByWeek.get(param) ?? 0);
      const expectedHours = owedWeeks.has(param) ? input.weeklyContractHours : 0;
      return {
        weekParam: param,
        weekLabel: formatWeekLabel(isoDateToUTC(param), input.locale),
        workedHours,
        expectedHours,
        delta: round2(workedHours - expectedHours),
        inProgress: param === currentParam,
      };
    });
}

/** Accumulates the confirmed balance — completed weeks only (§ module header). */
export function totalHoursBank(weeks: HoursBankWeek[]): HoursBankTotals {
  const completed = weeks.filter((week) => !week.inProgress);
  return {
    balance: round2(completed.reduce((sum, week) => sum + week.delta, 0)),
    workedHours: round2(completed.reduce((sum, week) => sum + week.workedHours, 0)),
    expectedHours: round2(completed.reduce((sum, week) => sum + week.expectedHours, 0)),
    weeksCounted: completed.length,
  };
}

/** en: "38h", "4.5h" — pt-PT: "38h", "4,5h" (decimal comma). */
export function formatHours(hours: number, locale: Locale = "en"): string {
  return `${formatNumber(round2(hours), locale)}h`;
}

/** "+4.5h" / "-3h" / "0h" — signed balance/delta amounts. */
export function formatSignedHours(hours: number, locale: Locale = "en"): string {
  const rounded = round2(hours);
  const formatted = formatNumber(rounded, locale);
  return rounded > 0 ? `+${formatted}h` : `${formatted}h`;
}

function formatNumber(value: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);
}
