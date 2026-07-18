/**
 * Server-only loader for the Settings screen's Holidays panel. Prisma access
 * only — mirrors the boundary in CONTEXT_SUMMARY.md §2 (the generated client
 * uses node:* builtins and must never reach a client component).
 */

import { formatWeekParam } from "@/lib/dates";
import { prisma } from "@/lib/db";

export interface HolidayListItem {
  id: string;
  name: string;
  /** "YYYY-MM-DD" */
  date: string;
  recurring: boolean;
  /** true when this row is global (applies to every store), not this store's own. */
  isGlobal: boolean;
}

/** Global holidays plus this store's own, sorted by date. */
export async function listHolidays(storeId: string): Promise<HolidayListItem[]> {
  const rows = await prisma.holiday.findMany({
    where: { OR: [{ storeId: null }, { storeId }] },
    orderBy: { date: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    date: formatWeekParam(r.date),
    recurring: r.recurring,
    isGlobal: r.storeId === null,
  }));
}
