/**
 * Server-only data loaders for the Schedule Builder. The only modules that
 * touch Prisma are this one and app/actions.ts — the generated client uses
 * node:* builtins and must never reach a client component.
 */

import { addDaysUTC, todayLocalIsoDate } from "@/lib/dates";
import { prisma } from "@/lib/db";
import { buildScheduleViewModel } from "@/lib/schedule-view";
import type { ScheduleViewModel, StoreOption } from "@/lib/types";

export async function getStores(): Promise<StoreOption[]> {
  return prisma.store.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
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
): Promise<ScheduleViewModel | null> {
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

  const userIds = users.map((u) => u.id);
  const [constraints, crossStoreShifts] = await Promise.all([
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
  ]);

  return buildScheduleViewModel({
    stores,
    storeId,
    storeName: store.name,
    weekStart,
    todayIso: todayLocalIsoDate(),
    status: schedule ? schedule.status : "EMPTY",
    users,
    shifts: schedule?.shifts ?? [],
    crossStoreShifts,
    constraints,
  });
}
