/**
 * Server-only data loader for the Settings screen (Step 4.3). Prisma access
 * only — mirrors the boundary documented in HANDOVER_FASE4.md §3: the
 * generated client uses node:* builtins and must never reach a client
 * component.
 */

import { prisma } from "@/lib/db";
import type { StoreSettings } from "@/lib/types";

export async function getStoreSettings(storeId: string): Promise<StoreSettings | null> {
  return prisma.store.findUnique({
    where: { id: storeId },
    select: {
      id: true,
      name: true,
      minStaffCapacity: true,
      peakStaffCapacity: true,
      peakTrafficRatio: true,
      minShiftMinutes: true,
      weatherAdjustmentEnabled: true,
    },
  });
}
