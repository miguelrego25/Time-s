/**
 * Server-only data loader for the Employees roster screen. Prisma access only
 * — mirrors the boundary in HANDOVER_FASE4.md §3: the generated client uses
 * node:* builtins and must never reach a client component.
 *
 * Read-only: this lists the `User` rows homed at a store, grouped by Rank
 * (the natural employee category — the DB has no separate category field),
 * matching how the Schedule Builder sidebar groups the same people.
 */

import { prisma } from "@/lib/db";
import { getT } from "@/lib/i18n/server";
import { initialsOf } from "@/lib/names";
import type { AccentColor, EmployeeRank, RosterEmployee, RosterGroup } from "@/lib/types";

/**
 * Loads the roster for one store, grouped by rank (empty groups dropped).
 * Employees are those whose home store is `storeId`; borrowed cross-store
 * staff (§6.5) belong to their own store's roster, so they're not listed here.
 */
export async function getStoreRoster(storeId: string): Promise<RosterGroup[]> {
  const { dict } = await getT();
  const RANK_GROUPS: Record<EmployeeRank, { id: string; label: string; accent: AccentColor }> = {
    RANK_1: { id: "rank-1", label: dict.schedule.seniorsGroup, accent: "tertiary" },
    RANK_2: { id: "rank-2", label: dict.schedule.juniorsGroup, accent: "primary" },
  };
  const users = await prisma.user.findMany({
    where: { homeStoreId: storeId },
    orderBy: [{ rank: "asc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      rank: true,
      contractType: true,
      weeklyContractHours: true,
      maxDailyHours: true,
      homeStoreId: true,
    },
  });

  const entriesByRank = new Map<EmployeeRank, RosterEmployee[]>();
  for (const u of users) {
    const list = entriesByRank.get(u.rank) ?? [];
    list.push({
      id: u.id,
      name: u.name,
      email: u.email,
      initials: initialsOf(u.name),
      role: u.role,
      rank: u.rank,
      contractType: u.contractType,
      weeklyContractHours: u.weeklyContractHours,
      maxDailyHours: u.maxDailyHours,
      homeStoreId: u.homeStoreId,
    });
    entriesByRank.set(u.rank, list);
  }

  return (Object.keys(RANK_GROUPS) as EmployeeRank[])
    .map((rank) => ({ ...RANK_GROUPS[rank], employees: entriesByRank.get(rank) ?? [] }))
    .filter((group) => group.employees.length > 0);
}
