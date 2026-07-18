/**
 * Server-only data loader for the Stores screen (admin console). Prisma
 * access only — mirrors the boundary in HANDOVER_FASE4.md §3: the generated
 * client uses node:* builtins and must never reach a client component.
 */

import { prisma } from "@/lib/db";
import type { StoreSummary } from "@/lib/types";

/**
 * Every store with a roster headcount, for the ADMIN-only Stores overview.
 * Scheduling parameters (minStaffCapacity, etc.) live on the per-store
 * Settings screen, not here — this is store identity/hours plus who's homed
 * there, matching PRD §3.1's "Criação/Edição de Lojas e Gestores".
 */
export async function getStoresOverview(): Promise<StoreSummary[]> {
  const stores = await prisma.store.findMany({
    orderBy: { name: "asc" },
    include: { employees: { select: { role: true } } },
  });

  return stores.map((s) => ({
    id: s.id,
    name: s.name,
    openTime: s.openTime,
    closeTime: s.closeTime,
    employeeCount: s.employees.length,
    managerCount: s.employees.filter((e) => e.role === "MANAGER").length,
  }));
}
