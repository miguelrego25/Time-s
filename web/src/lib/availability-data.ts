/**
 * Server-only loader for a user's OWN availability constraints (Phase 5.3
 * employee self-service). Prisma access only — same boundary as the other
 * loaders (HANDOVER_FASE4.md §3): the generated client uses node:* builtins
 * and must never reach a client component.
 */

import { formatWeekParam } from "@/lib/dates";
import { prisma } from "@/lib/db";

/** One constraint row, shaped for display (dates as inclusive wall-time days). */
export interface MyConstraint {
  id: string;
  type: string;
  /** Inclusive first day as "YYYY-MM-DD". */
  startDate: string;
  /** Inclusive last day as "YYYY-MM-DD" (stored end is exclusive midnight). */
  endDate: string;
  reason: string | null;
}

/**
 * Lists the given user's constraints, upcoming/most-recent first. Whole-day
 * absences are stored as [start 00:00, end+1 00:00); we present the inclusive
 * last day by subtracting one day from the exclusive end.
 */
export async function getMyConstraints(userId: string): Promise<MyConstraint[]> {
  const rows = await prisma.availabilityConstraint.findMany({
    where: { userId },
    orderBy: { startsAt: "desc" },
  });
  return rows.map((row) => {
    const lastDay = new Date(row.endsAt.getTime() - 24 * 60 * 60 * 1000);
    return {
      id: row.id,
      type: row.type,
      startDate: formatWeekParam(row.startsAt),
      endDate: formatWeekParam(lastDay),
      reason: row.reason,
    };
  });
}
