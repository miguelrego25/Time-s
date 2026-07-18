/** Zod validation of the engine's inputs (PRD §8: strict validation). */

import { z } from "zod";

import { BLOCKS_PER_DAY, DAYS_PER_WEEK } from "@/lib/dates";
import { trafficPatternDataSchema } from "@/lib/validation/traffic-pattern";

const blockRangeSchema = z
  .object({
    dayIndex: z.number().int().min(0).max(DAYS_PER_WEEK - 1),
    startBlock: z.number().int().min(0).max(BLOCKS_PER_DAY),
    endBlock: z.number().int().min(0).max(BLOCKS_PER_DAY),
  })
  .refine((r) => r.startBlock < r.endBlock, {
    message: "startBlock must be before endBlock",
  });

const hhmm = z.string().regex(/^\d{2}:\d{2}$/, "expected HH:mm");

export const engineInputSchema = z.object({
  storeId: z.string().min(1),
  weekStartIso: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  store: z.object({
    id: z.string().min(1),
    openTime: hhmm,
    closeTime: hhmm,
    minStaffCapacity: z.number().nonnegative(),
    peakStaffCapacity: z.number().nonnegative(),
    peakTrafficRatio: z.number().positive(),
    minShiftMinutes: z.number().int().positive(),
  }),
  employees: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string(),
      rank: z.enum(["RANK_1", "RANK_2"]),
      weeklyContractHours: z.number().positive(),
      maxDailyHours: z.number().positive(),
      hoursBankBalance: z.number(),
    }),
  ),
  unavailable: z.array(blockRangeSchema.and(z.object({ userId: z.string(), type: z.string() }))),
  crossStoreBusy: z.array(blockRangeSchema.and(z.object({ userId: z.string() }))),
  traffic: trafficPatternDataSchema.nullable(),
  existingAssignments: z
    .array(blockRangeSchema.and(z.object({ userId: z.string(), rank: z.enum(["RANK_1", "RANK_2"]) })))
    .default([]),
});
