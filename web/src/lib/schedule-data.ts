/**
 * Server-only data loaders for the Schedule Builder. The only modules that
 * touch Prisma are this one and app/actions.ts — the generated client uses
 * node:* builtins and must never reach a client component.
 */

import { addDaysUTC, todayLocalIsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import type { ValidatorConstraint } from "@/lib/engine/validation";
import type { T } from "@/lib/i18n/server";
import {
  buildScheduleViewModel,
  type ExternalUserRow,
  type ShiftRow,
} from "@/lib/schedule-view";
import type { ScheduleViewModel, StoreOption } from "@/lib/types";
import { getApprovedVacationConstraints } from "@/lib/vacation-data";

export async function getStores(): Promise<StoreOption[]> {
  return prisma.store.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
}

/** Options controlling what a given viewer is allowed to load. */
export interface ScheduleDataOptions {
  /**
   * When false, DRAFT (unpublished) shift data is not loaded or returned —
   * the week is shaped as if empty. Used for EMPLOYEE viewers, who may only
   * see published schedules (Phase 5.3): draft rows never reach them, not
   * even over the wire. Defaults to true (managers/admins see drafts).
   */
  includeDrafts?: boolean;
}

/**
 * Loads and shapes everything the page needs for one store + week.
 * Read-only: a week with no Schedule row renders an empty grid (status
 * EMPTY); rows are only created by Publish or Auto-Generate.
 */
export async function getScheduleData(
  storeId: string,
  weekStart: Date,
  stores: StoreOption[],
  t: T,
  options: ScheduleDataOptions = {},
): Promise<ScheduleViewModel | null> {
  const includeDrafts = options.includeDrafts ?? true;
  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return null;

  const weekEnd = addDaysUTC(weekStart, 7);

  const [schedule, users] = await Promise.all([
    prisma.schedule.findUnique({
      where: { storeId_weekStart: { storeId, weekStart } },
      include: { shifts: true },
    }),
    // Home staff plus anyone "imported" into this store's week (§6.5).
    prisma.user.findMany({
      where: {
        OR: [
          { homeStoreId: storeId },
          { shifts: { some: { storeId, startsAt: { gte: weekStart, lt: weekEnd } } } },
        ],
      },
    }),
  ]);

  // Isolation: an employee only ever sees a published week. If the loaded
  // schedule isn't published and drafts are disallowed, drop its shifts so no
  // draft assignment is serialized to the client.
  const scheduleShifts =
    includeDrafts || schedule?.status === "PUBLISHED" ? (schedule?.shifts ?? []) : [];

  const userIds = users.map((u) => u.id);
  const [availabilityConstraints, crossStoreShifts, approvedVacation] = await Promise.all([
    prisma.availabilityConstraint.findMany({
      where: {
        userId: { in: userIds },
        startsAt: { lt: weekEnd },
        endsAt: { gt: weekStart },
      },
    }),
    prisma.shift.findMany({
      where: {
        userId: { in: userIds },
        storeId: { not: storeId },
        startsAt: { lt: weekEnd },
        endsAt: { gt: weekStart },
      },
    }),
    // Only APPROVED vacation requests block scheduling (user decision
    // 2026-07-16) — PENDING/REJECTED ones have no operational effect yet.
    getApprovedVacationConstraints(userIds, weekStart, weekEnd),
  ]);
  const constraints = [...availabilityConstraints, ...approvedVacation];

  // Phase 4.2 (cross-store borrowing): only worth loading other stores' rosters
  // when there are gaps to fill. Their shifts anywhere this week feed the
  // overlap check that inhibits borrowing someone already booked (§6.5).
  const hasGaps = scheduleShifts.some((s) => s.userId === null);
  let externalUsers: ExternalUserRow[] = [];
  let externalShifts: ShiftRow[] = [];
  let externalConstraints: ValidatorConstraint[] = [];
  if (hasGaps) {
    const others = await prisma.user.findMany({
      where: { homeStoreId: { not: storeId }, NOT: { id: { in: userIds } } },
    });
    const storeNameById = new Map(stores.map((s) => [s.id, s.name]));
    externalUsers = others.map((u) => ({
      id: u.id,
      name: u.name,
      rank: u.rank,
      contractType: u.contractType,
      weeklyContractHours: u.weeklyContractHours,
      maxDailyHours: u.maxDailyHours,
      storeName: (u.homeStoreId ? storeNameById.get(u.homeStoreId) : undefined) ?? "Other store",
    }));
    const externalIds = others.map((u) => u.id);
    if (externalIds.length > 0) {
      const [shifts, availability, vacation] = await Promise.all([
        prisma.shift.findMany({
          where: {
            userId: { in: externalIds },
            startsAt: { lt: weekEnd },
            endsAt: { gt: weekStart },
          },
        }),
        prisma.availabilityConstraint.findMany({
          where: {
            userId: { in: externalIds },
            startsAt: { lt: weekEnd },
            endsAt: { gt: weekStart },
          },
        }),
        getApprovedVacationConstraints(externalIds, weekStart, weekEnd),
      ]);
      externalShifts = shifts;
      externalConstraints = [...availability, ...vacation];
    }
  }

  return buildScheduleViewModel(
    {
      stores,
      storeId,
      storeName: store.name,
      weekStart,
      todayIso: todayLocalIsoDate(),
      status: schedule ? schedule.status : "EMPTY",
      users,
      shifts: scheduleShifts,
      crossStoreShifts,
      constraints,
      externalUsers,
      externalShifts,
      externalConstraints,
    },
    t,
  );
}
