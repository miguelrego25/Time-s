/**
 * Server-only data loader for vacation requests (user decision 2026-07-16).
 * Prisma access only — same boundary as availability-data.ts/hours-data.ts:
 * the generated client uses node:* builtins and must never reach a client
 * component.
 *
 * Separate model from AvailabilityConstraint on purpose: a VacationRequest
 * goes through a PENDING → APPROVED/REJECTED workflow (approved by the
 * requester's home-store manager, or an ADMIN), while the other absence
 * types stay immediate/unapproved via the existing Availability screen.
 */

import { addDaysUTC, daysBetweenUTC, formatWeekParam, isoDateToUTC, todayLocalIsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import type { ValidatorConstraint } from "@/lib/engine/validation";
import { initialsOf } from "@/lib/names";

export type VacationStatus = "PENDING" | "APPROVED" | "REJECTED";

/** One of the caller's own requests, shaped for display. */
export interface MyVacationRequest {
  id: string;
  status: VacationStatus;
  /** Inclusive first day as "YYYY-MM-DD". */
  startDate: string;
  /** Inclusive last day as "YYYY-MM-DD" (stored end is exclusive midnight). */
  endDate: string;
  reason: string | null;
  reviewNote: string | null;
}

/**
 * Lists the given user's vacation requests, most recent first. Whole-day
 * ranges are stored as [start 00:00, end+1 00:00); we present the inclusive
 * last day by subtracting one day from the exclusive end (via addDaysUTC,
 * never a raw `new Date` — see lib/dates.ts's module header).
 */
export async function getMyVacationRequests(userId: string): Promise<MyVacationRequest[]> {
  const rows = await prisma.vacationRequest.findMany({
    where: { userId },
    orderBy: { startsAt: "desc" },
  });
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    startDate: formatWeekParam(row.startsAt),
    endDate: formatWeekParam(addDaysUTC(row.endsAt, -1)),
    reason: row.reason,
    reviewNote: row.reviewNote,
  }));
}

/** One PENDING request awaiting a manager/admin decision. */
export interface PendingVacationRequest {
  id: string;
  userId: string;
  userName: string;
  initials: string;
  storeId: string;
  storeName: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

/**
 * PENDING requests routed for approval, oldest first (first-in, first
 * reviewed). Pass store ids to scope (a manager's own store); omit for every
 * store (admin) — same optional-scope convention as
 * hours-data.ts::getHoursBankOverview.
 */
export async function getPendingVacationRequests(
  storeIds?: string[],
): Promise<PendingVacationRequest[]> {
  const rows = await prisma.vacationRequest.findMany({
    where: { status: "PENDING", storeId: storeIds ? { in: storeIds } : undefined },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { name: true } }, store: { select: { name: true } } },
  });
  return rows.map((row) => ({
    id: row.id,
    userId: row.userId,
    userName: row.user.name,
    initials: initialsOf(row.user.name),
    storeId: row.storeId,
    storeName: row.store.name,
    startDate: formatWeekParam(row.startsAt),
    endDate: formatWeekParam(addDaysUTC(row.endsAt, -1)),
    reason: row.reason,
  }));
}

/** The current-year window, as [start 00:00, next-year Jan 1 00:00). */
function currentYearBounds(): { year: number; yearStart: Date; yearEnd: Date } {
  const year = Number(todayLocalIsoDate().slice(0, 4));
  const yearStart = isoDateToUTC(`${year}-01-01`);
  const yearEnd = addDaysUTC(isoDateToUTC(`${year}-12-31`), 1);
  return { year, yearStart, yearEnd };
}

/** Whole days of `[startsAt, endsAt)` that fall within `[yearStart, yearEnd)`. */
function daysInYear(startsAt: Date, endsAt: Date, yearStart: Date, yearEnd: Date): number {
  const overlapStart = startsAt > yearStart ? startsAt : yearStart;
  const overlapEnd = endsAt < yearEnd ? endsAt : yearEnd;
  return Math.max(0, daysBetweenUTC(overlapStart, overlapEnd));
}

/** One employee's row on the HR/Admin allowance-configuration screen. */
export interface VacationAllowanceRow {
  userId: string;
  name: string;
  initials: string;
  role: string;
  storeId: string | null;
  storeName: string | null;
  vacationDaysPerYear: number;
  usedDays: number;
  remainingDays: number;
}

/**
 * Every employee's annual allowance plus this year's APPROVED usage — the
 * HR/Admin "configure vacation days" screen (user decision 2026-07-16: an
 * annual quota per employee, not manual entry management).
 */
export async function getVacationAllowances(): Promise<{
  year: number;
  rows: VacationAllowanceRow[];
}> {
  const { year, yearStart, yearEnd } = currentYearBounds();

  const [users, approved] = await Promise.all([
    prisma.user.findMany({
      orderBy: [{ homeStoreId: "asc" }, { name: "asc" }],
      select: {
        id: true,
        name: true,
        role: true,
        vacationDaysPerYear: true,
        homeStoreId: true,
        homeStore: { select: { name: true } },
      },
    }),
    prisma.vacationRequest.findMany({
      where: { status: "APPROVED", startsAt: { lt: yearEnd }, endsAt: { gt: yearStart } },
      select: { userId: true, startsAt: true, endsAt: true },
    }),
  ]);

  const usedByUser = new Map<string, number>();
  for (const r of approved) {
    const days = daysInYear(r.startsAt, r.endsAt, yearStart, yearEnd);
    usedByUser.set(r.userId, (usedByUser.get(r.userId) ?? 0) + days);
  }

  return {
    year,
    rows: users.map((u) => {
      const usedDays = usedByUser.get(u.id) ?? 0;
      return {
        userId: u.id,
        name: u.name,
        initials: initialsOf(u.name),
        role: u.role,
        storeId: u.homeStoreId,
        storeName: u.homeStore?.name ?? null,
        vacationDaysPerYear: u.vacationDaysPerYear,
        usedDays,
        remainingDays: u.vacationDaysPerYear - usedDays,
      };
    }),
  };
}

/** This year's confirmed usage for one employee (own-view balance display). */
export async function getMyVacationUsage(userId: string): Promise<{ year: number; usedDays: number }> {
  const { year, yearStart, yearEnd } = currentYearBounds();
  const rows = await prisma.vacationRequest.findMany({
    where: { userId, status: "APPROVED", startsAt: { lt: yearEnd }, endsAt: { gt: yearStart } },
    select: { startsAt: true, endsAt: true },
  });
  const usedDays = rows.reduce((sum, r) => sum + daysInYear(r.startsAt, r.endsAt, yearStart, yearEnd), 0);
  return { year, usedDays };
}

/**
 * APPROVED vacation requests for `userIds` overlapping `[rangeStart,
 * rangeEnd)`, shaped as engine/read-path constraints (same
 * ValidatorConstraint the AvailabilityConstraint table feeds). PENDING and
 * REJECTED requests never block scheduling — only an approved one has any
 * operational effect. Consumed by app/actions.ts::generateSchedule (engine
 * input) and lib/schedule-data.ts (read-path conflict validator); lib/engine/
 * itself stays untouched, same pattern as the hours-bank/holiday/weather
 * signals it's already fed.
 */
export async function getApprovedVacationConstraints(
  userIds: string[],
  rangeStart: Date,
  rangeEnd: Date,
): Promise<ValidatorConstraint[]> {
  if (userIds.length === 0) return [];
  const rows = await prisma.vacationRequest.findMany({
    where: {
      userId: { in: userIds },
      status: "APPROVED",
      startsAt: { lt: rangeEnd },
      endsAt: { gt: rangeStart },
    },
    select: { userId: true, startsAt: true, endsAt: true, reason: true },
  });
  return rows.map((r) => ({
    userId: r.userId,
    type: "VACATION",
    startsAt: r.startsAt,
    endsAt: r.endsAt,
    reason: r.reason,
  }));
}
