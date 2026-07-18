/**
 * Server-only data loader for the Hours Bank screen. Prisma access only —
 * same boundary as schedule-data.ts / employees-data.ts: the generated client
 * must never reach a client component. All the math lives in the pure mapper
 * (lib/hours-view.ts); this module just shapes the queries.
 *
 * Never writes on the read path. Callers are responsible for authorization
 * (authz.ts) BEFORE showing what these functions return.
 */

import { prisma } from "@/lib/db";
import { mondayOfCurrentWeek } from "@/lib/dates";
import { buildHoursBankWeeks, totalHoursBank, type BankShift } from "@/lib/hours-view";
import type { Locale } from "@/lib/i18n/locales";
import { initialsOf } from "@/lib/names";
import type { HoursBankDetail, HoursBankStoreGroup } from "@/lib/types";

const bankUserSelect = {
  id: true,
  name: true,
  role: true,
  rank: true,
  weeklyContractHours: true,
  homeStoreId: true,
} as const;

/** (store, week) pairs with a PUBLISHED schedule up to the current week. */
function loadPublishedWeeks(currentMonday: Date) {
  return prisma.schedule.findMany({
    where: { status: "PUBLISHED", weekStart: { lte: currentMonday } },
    select: { storeId: true, weekStart: true },
  });
}

/**
 * These users' shifts in PUBLISHED schedules up to the current week, across
 * ALL stores — borrowed cross-store work (§6.5) credits the worker's bank.
 */
async function loadBankShifts(
  userIds: string[],
  currentMonday: Date,
): Promise<Map<string, BankShift[]>> {
  if (userIds.length === 0) return new Map();
  const rows = await prisma.shift.findMany({
    where: {
      userId: { in: userIds },
      schedule: { status: "PUBLISHED", weekStart: { lte: currentMonday } },
    },
    select: {
      userId: true,
      startsAt: true,
      endsAt: true,
      schedule: { select: { weekStart: true } },
    },
  });

  const byUser = new Map<string, BankShift[]>();
  for (const row of rows) {
    if (!row.userId) continue; // unreachable given the filter; keeps types honest
    const list = byUser.get(row.userId) ?? [];
    list.push({ startsAt: row.startsAt, endsAt: row.endsAt, weekStart: row.schedule.weekStart });
    byUser.set(row.userId, list);
  }
  return byUser;
}

/**
 * Overview for managers/admins: employees grouped by home store, each with
 * their accumulated balance. Pass store ids to scope (a manager's own store);
 * omit for every store (admin). Stores without employees are kept so the
 * screen can say so explicitly.
 */
export async function getHoursBankOverview(
  storeIds?: string[],
  locale?: Locale,
): Promise<HoursBankStoreGroup[]> {
  const currentMonday = mondayOfCurrentWeek();

  const stores = await prisma.store.findMany({
    where: storeIds ? { id: { in: storeIds } } : undefined,
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });

  const users = await prisma.user.findMany({
    where: { homeStoreId: { in: stores.map((s) => s.id) } },
    orderBy: [{ rank: "asc" }, { name: "asc" }],
    select: bankUserSelect,
  });

  const [publishedWeeks, shiftsByUser] = await Promise.all([
    loadPublishedWeeks(currentMonday),
    loadBankShifts(
      users.map((u) => u.id),
      currentMonday,
    ),
  ]);

  return stores.map((store) => ({
    storeId: store.id,
    storeName: store.name,
    employees: users
      .filter((u) => u.homeStoreId === store.id)
      .map((u) => {
        const weeks = buildHoursBankWeeks({
          homeStoreId: u.homeStoreId,
          weeklyContractHours: u.weeklyContractHours,
          shifts: shiftsByUser.get(u.id) ?? [],
          publishedWeeks,
          currentMonday,
          locale,
        });
        return {
          userId: u.id,
          name: u.name,
          initials: initialsOf(u.name),
          role: u.role,
          rank: u.rank,
          weeklyContractHours: u.weeklyContractHours,
          ...totalHoursBank(weeks),
        };
      }),
  }));
}

/** The user fields the bank needs to compute one balance. */
export interface HoursBankBalanceUser {
  id: string;
  homeStoreId: string | null;
  weeklyContractHours: number;
}

/**
 * Confirmed hours-bank balance per user (completed PUBLISHED weeks only — see
 * hours-view.ts), keyed by user id. Used by Auto-Generate (app/actions.ts) to
 * feed the engine's hours-bank scoring signal; a user absent from the result
 * simply has no bank history yet (caller defaults to 0).
 */
export async function getHoursBankBalances(
  users: HoursBankBalanceUser[],
): Promise<Map<string, number>> {
  const currentMonday = mondayOfCurrentWeek();
  const [publishedWeeks, shiftsByUser] = await Promise.all([
    loadPublishedWeeks(currentMonday),
    loadBankShifts(
      users.map((u) => u.id),
      currentMonday,
    ),
  ]);

  const balances = new Map<string, number>();
  for (const user of users) {
    const weeks = buildHoursBankWeeks({
      homeStoreId: user.homeStoreId,
      weeklyContractHours: user.weeklyContractHours,
      shifts: shiftsByUser.get(user.id) ?? [],
      publishedWeeks,
      currentMonday,
    });
    balances.set(user.id, totalHoursBank(weeks).balance);
  }
  return balances;
}

/**
 * One user's full per-week ledger (own view, or a manager/admin drill-down).
 * Returns null for an unknown id — callers show the same forbidden state for
 * "missing" and "not allowed" so ids can't be probed.
 */
export async function getUserHoursBank(
  userId: string,
  locale?: Locale,
): Promise<HoursBankDetail | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { ...bankUserSelect, homeStore: { select: { name: true } } },
  });
  if (!user) return null;

  const currentMonday = mondayOfCurrentWeek();
  const [publishedWeeks, shiftsByUser] = await Promise.all([
    loadPublishedWeeks(currentMonday),
    loadBankShifts([user.id], currentMonday),
  ]);

  const weeks = buildHoursBankWeeks({
    homeStoreId: user.homeStoreId,
    weeklyContractHours: user.weeklyContractHours,
    shifts: shiftsByUser.get(user.id) ?? [],
    publishedWeeks,
    currentMonday,
    locale,
  });

  return {
    userId: user.id,
    name: user.name,
    initials: initialsOf(user.name),
    role: user.role,
    rank: user.rank,
    weeklyContractHours: user.weeklyContractHours,
    homeStoreId: user.homeStoreId,
    storeName: user.homeStore?.name ?? null,
    weeks,
    ...totalHoursBank(weeks),
  };
}
