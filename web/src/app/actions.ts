"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { addDaysUTC, dateAtBlock, formatWeekParam, parseWeekParam } from "@/lib/dates";
import { prisma } from "@/lib/db";
import {
  generateWeekSchedule,
  printTrace,
  roleLabelForBlock,
  toBlockRanges,
  type EngineInput,
} from "@/lib/engine";
import { parseTrafficPattern } from "@/lib/validation/traffic-pattern";
import { ScheduleStatus } from "@/generated/prisma/enums";

const scheduleTargetSchema = z.object({
  storeId: z.string().min(1),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

function readTarget(formData: FormData): { storeId: string; weekStart: Date } | null {
  const parsed = scheduleTargetSchema.safeParse({
    storeId: formData.get("storeId"),
    week: formData.get("week"),
  });
  if (!parsed.success) return null;
  const weekStart = parseWeekParam(parsed.data.week);
  return weekStart ? { storeId: parsed.data.storeId, weekStart } : null;
}

/**
 * Publishes the visible week (DRAFT → PUBLISHED). Bound to the toolbar's
 * <form> so it works without client JS. Publishing a week with no Schedule
 * row yet creates it (an intentionally empty published week is legal).
 */
export async function publishSchedule(formData: FormData): Promise<void> {
  const target = readTarget(formData);
  if (!target) return;

  const store = await prisma.store.findUnique({ where: { id: target.storeId } });
  if (!store) return;

  // publishedAt is audit metadata — a real instant, not wall-time domain data.
  const publishedAt = new Date();
  await prisma.schedule.upsert({
    where: { storeId_weekStart: { storeId: store.id, weekStart: target.weekStart } },
    create: {
      storeId: store.id,
      weekStart: target.weekStart,
      status: ScheduleStatus.PUBLISHED,
      publishedAt,
    },
    update: { status: ScheduleStatus.PUBLISHED, publishedAt },
  });
  revalidatePath("/");
}

export interface GenerateSummary {
  shifts: number;
  hours: number;
  gaps: number;
  gapHours: number;
  conflicts: number;
  coveragePercent: number;
  warnings: string[];
}

export interface GenerateState {
  ok: boolean;
  message: string;
  summary?: GenerateSummary;
}

/**
 * Runs the scheduling engine for the visible week and replaces its DRAFT
 * shifts transactionally. Uncoverable demand is persisted as unassigned
 * shifts (§6.4), which the grid renders in its amber "Unassigned" row.
 *
 * A PUBLISHED week is never overwritten — the manager must unpublish first.
 */
export async function generateSchedule(
  _prevState: GenerateState | null,
  formData: FormData,
): Promise<GenerateState> {
  const target = readTarget(formData);
  if (!target) return { ok: false, message: "Invalid store or week." };
  const { storeId, weekStart } = target;

  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return { ok: false, message: "Store not found." };

  const existing = await prisma.schedule.findUnique({
    where: { storeId_weekStart: { storeId, weekStart } },
  });
  if (existing?.status === ScheduleStatus.PUBLISHED) {
    return {
      ok: false,
      message: "This week is published. Unpublish it before regenerating.",
    };
  }

  const weekEnd = addDaysUTC(weekStart, 7);
  const employees = await prisma.user.findMany({
    where: { homeStoreId: storeId },
    orderBy: { id: "asc" },
  });
  if (employees.length === 0) {
    return { ok: false, message: "This store has no employees to schedule." };
  }
  const userIds = employees.map((e) => e.id);

  const [constraints, crossStoreShifts, traffic] = await Promise.all([
    prisma.availabilityConstraint.findMany({
      where: { userId: { in: userIds }, startsAt: { lt: weekEnd }, endsAt: { gt: weekStart } },
    }),
    prisma.shift.findMany({
      where: {
        userId: { in: userIds },
        storeId: { not: storeId },
        startsAt: { lt: weekEnd },
        endsAt: { gt: weekStart },
      },
    }),
    prisma.trafficPattern.findFirst({
      where: { storeId, isActive: true },
      orderBy: { effectiveFrom: "desc" },
    }),
  ]);

  const input: EngineInput = {
    storeId,
    // Derived, not echoed from the form: parseWeekParam snapped it to Monday.
    weekStartIso: formatWeekParam(weekStart),
    store: {
      id: store.id,
      openTime: store.openTime,
      closeTime: store.closeTime,
      minStaffCapacity: store.minStaffCapacity,
      peakStaffCapacity: store.peakStaffCapacity,
      peakTrafficRatio: store.peakTrafficRatio,
      minShiftMinutes: store.minShiftMinutes,
    },
    employees: employees.map((e) => ({
      id: e.id,
      name: e.name,
      rank: e.rank,
      weeklyContractHours: e.weeklyContractHours,
      maxDailyHours: e.maxDailyHours,
    })),
    unavailable: constraints.flatMap((c) =>
      toBlockRanges(weekStart, c.startsAt, c.endsAt).map((range) => ({
        ...range,
        userId: c.userId,
        type: c.type,
      })),
    ),
    crossStoreBusy: crossStoreShifts.flatMap((s) =>
      s.userId
        ? toBlockRanges(weekStart, s.startsAt, s.endsAt).map((range) => ({
            ...range,
            userId: s.userId as string,
          }))
        : [],
    ),
    traffic: traffic ? parseTrafficPattern(traffic.data) : null,
  };

  const result = generateWeekSchedule(input);
  printTrace(result.trace, `Auto-Generate · ${store.name} · week of ${input.weekStartIso}`);

  await prisma.$transaction(async (tx) => {
    const schedule = await tx.schedule.upsert({
      where: { storeId_weekStart: { storeId, weekStart } },
      create: { storeId, weekStart, status: ScheduleStatus.DRAFT },
      update: { status: ScheduleStatus.DRAFT, publishedAt: null },
    });
    // Replace wholesale: NULL userIds make the [userId, startsAt, endsAt]
    // unique index non-restrictive for gap rows, so upserting would duplicate.
    await tx.shift.deleteMany({ where: { scheduleId: schedule.id } });
    await tx.shift.createMany({
      data: [
        ...result.assignments.map((a) => ({
          scheduleId: schedule.id,
          storeId,
          userId: a.userId,
          startsAt: dateAtBlock(weekStart, a.dayIndex, a.startBlock),
          endsAt: dateAtBlock(weekStart, a.dayIndex, a.endBlock),
          roleLabel: roleLabelForBlock(a.startBlock),
        })),
        ...result.gaps.map((g) => ({
          scheduleId: schedule.id,
          storeId,
          userId: null,
          startsAt: dateAtBlock(weekStart, g.dayIndex, g.startBlock),
          endsAt: dateAtBlock(weekStart, g.dayIndex, g.endBlock),
          roleLabel: "Unassigned",
        })),
      ],
    });
  });

  revalidatePath("/");

  const { stats } = result;
  return {
    ok: true,
    message:
      stats.gapCount > 0
        ? "Schedule generated with gaps that need manual assignment."
        : "Schedule generated — full coverage.",
    summary: {
      shifts: stats.assignedShifts,
      hours: Math.round(stats.assignedHours * 10) / 10,
      gaps: stats.gapCount,
      gapHours: Math.round(stats.gapHours * 10) / 10,
      conflicts: result.conflicts.length,
      coveragePercent: Math.round(stats.coverageRatio * 100),
      warnings: stats.warnings,
    },
  };
}
