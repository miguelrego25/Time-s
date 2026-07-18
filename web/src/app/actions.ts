"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import {
  canApproveVacation,
  canConfigureStore,
  canEditSchedule,
  canManageEmployee,
  canManageHolidays,
  canManageStores,
  canManageVacationAllowances,
  canOnboardEmployees,
  canViewStore,
  isAdmin,
  rolesAssignableBy,
} from "@/lib/authz";
import {
  addDaysUTC,
  dateAtBlock,
  dateAtMinutes,
  dayIndexOf,
  durationHours,
  formatWeekParam,
  isoDateToUTC,
  parseHHmm,
  parseWeekParam,
  todayLocalIsoDate,
} from "@/lib/dates";
import { prisma } from "@/lib/db";
import { getHoursBankBalances } from "@/lib/hours-data";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { isLocale, DEFAULT_LOCALE } from "@/lib/i18n/locales";
import { notifySchedulePublished, type RecipientSchedule } from "@/lib/notifications";
import {
  generateWeekSchedule,
  printTrace,
  roleLabelForBlock,
  toBlockRanges,
  type EngineInput,
} from "@/lib/engine";
import type { EngineStore } from "@/lib/engine/types";
import { parseTrafficPattern } from "@/lib/validation/traffic-pattern";
import { applyHolidayTraffic, holidayDayIndexes } from "@/lib/holidays";
import { fetchWeeklyWeather } from "@/lib/weather/api";
import { applyWeatherModifiers } from "@/lib/weather/modifiers";
import { getApprovedVacationConstraints } from "@/lib/vacation-data";
import {
  ConstraintType,
  ContractType,
  Rank,
  ScheduleStatus,
  UserRole,
  VacationRequestStatus,
} from "@/generated/prisma/enums";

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

export interface PublishState {
  ok: boolean;
  message: string;
}

/**
 * Publishes the visible week (DRAFT → PUBLISHED). Used with `useActionState`
 * in <PublishButton>, so it takes (prevState, formData) and returns a typed
 * result the client turns into a toast; the bound <form> still works without
 * client JS (it just won't get the toast). Publishing a week with no Schedule
 * row yet creates it (an intentionally empty published week is legal).
 *
 * On success, employees with shifts that week are emailed (Phase 6.1). That
 * notification is best-effort: it never blocks or fails the publish.
 */
export async function publishSchedule(
  _prevState: PublishState | null,
  formData: FormData,
): Promise<PublishState> {
  const { dict } = await getT();
  const target = readTarget(formData);
  if (!target) return { ok: false, message: dict.actions.invalidStoreOrWeek };

  // RBAC + isolation: only an ADMIN (any store) or the MANAGER of this exact
  // store may publish. The button is never rendered to unauthorized users, so
  // reaching here without permission means a forged request.
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canEditSchedule(user, target.storeId)) {
    return { ok: false, message: dict.actions.noPermissionPublish };
  }

  const store = await prisma.store.findUnique({ where: { id: target.storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  // publishedAt is audit metadata — a real instant, not wall-time domain data.
  const publishedAt = new Date();
  const schedule = await prisma.schedule.upsert({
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

  const notified = await notifyPublishedSchedule(schedule.id, store.name, target.weekStart);

  let message = dict.actions.schedulePublished;
  if (notified.mocked && notified.attempted > 0) {
    message = dict.actions.schedulePublishedLogged(notified.attempted);
  } else if (notified.sent > 0) {
    const failedNote = notified.failed > 0 ? dict.actions.notifiedFailedSuffix(notified.failed) : "";
    message = dict.actions.schedulePublishedNotified(notified.sent, failedNote);
  } else if (notified.attempted === 0) {
    message = dict.actions.schedulePublishedNoEmployees;
  } else {
    message = dict.actions.schedulePublishedNotificationsFailed;
  }
  return { ok: true, message };
}

/**
 * Builds one email per employee assigned to the published week and hands them
 * to the notifier. Best-effort: any failure is swallowed so a DB-committed
 * publish is never reported as failed. Each recipient is notified in THEIR
 * OWN saved language (User.locale), not the publishing manager's.
 */
async function notifyPublishedSchedule(scheduleId: string, storeName: string, weekStart: Date) {
  try {
    const shifts = await prisma.shift.findMany({
      where: { scheduleId, userId: { not: null } },
      include: { user: { select: { name: true, email: true, locale: true } } },
      orderBy: { startsAt: "asc" },
    });

    // Group the week's shifts by employee, preserving chronological order.
    const byUser = new Map<string, RecipientSchedule>();
    for (const shift of shifts) {
      if (!shift.user) continue;
      const key = shift.userId as string;
      const entry =
        byUser.get(key) ??
        {
          name: shift.user.name,
          email: shift.user.email,
          locale: isLocale(shift.user.locale) ? shift.user.locale : DEFAULT_LOCALE,
          shifts: [],
          totalHours: 0,
        };
      entry.shifts.push({
        startsAt: shift.startsAt,
        endsAt: shift.endsAt,
        role: shift.roleLabel,
      });
      entry.totalHours =
        Math.round((entry.totalHours + durationHours(shift.startsAt, shift.endsAt)) * 10) / 10;
      byUser.set(key, entry);
    }

    return await notifySchedulePublished({
      storeName,
      weekStart,
      recipients: [...byUser.values()],
    });
  } catch (err) {
    console.error("[notifications] Publish notification step failed:", err);
    return { attempted: 0, sent: 0, failed: 0, mocked: false };
  }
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
  /**
   * True only when `mode: "preserve"` could not build a legal schedule around
   * the week's existing manual assignments (a hard-rule conflict — overlap,
   * a Rank 2 left alone, or someone scheduled while unavailable — survives
   * even after the engine tried to fill around them). Nothing was written to
   * the DB on this path. The UI offers "start fresh" or "keep editing".
   */
  manualConflict?: boolean;
}

/**
 * Runs the scheduling engine for the visible week and replaces its DRAFT
 * shifts transactionally. Uncoverable demand is persisted as unassigned
 * shifts (§6.4), which the grid renders in its amber "Unassigned" row.
 *
 * Two modes (`mode` form field, default `"replace"`):
 * - `"replace"` — wipes the week and regenerates from a blank slate (original
 *   behavior, unchanged).
 * - `"preserve"` — seeds the engine with the week's currently *assigned*
 *   shifts (manual edits) as `EngineInput.existingAssignments`, so it only
 *   fills what's still missing instead of starting over. If a hard-rule
 *   conflict survives that attempt, nothing is persisted and `manualConflict`
 *   is set instead (see `GenerateState`).
 *
 * A PUBLISHED week is never overwritten — the manager must unpublish first.
 */
export async function generateSchedule(
  _prevState: GenerateState | null,
  formData: FormData,
): Promise<GenerateState> {
  const { dict } = await getT();
  const target = readTarget(formData);
  if (!target) return { ok: false, message: dict.actions.invalidStoreOrWeek };
  const { storeId, weekStart } = target;
  const mode: "replace" | "preserve" = formData.get("mode") === "preserve" ? "preserve" : "replace";

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canEditSchedule(user, storeId)) {
    return { ok: false, message: dict.actions.noPermissionGenerate };
  }

  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  const existing = await prisma.schedule.findUnique({
    where: { storeId_weekStart: { storeId, weekStart } },
  });
  if (existing?.status === ScheduleStatus.PUBLISHED) {
    return { ok: false, message: dict.actions.weekPublishedUnpublishFirst };
  }

  const weekEnd = addDaysUTC(weekStart, 7);
  const employees = await prisma.user.findMany({
    where: { homeStoreId: storeId },
    orderBy: { id: "asc" },
  });
  if (employees.length === 0) {
    return { ok: false, message: dict.actions.noEmployeesToSchedule };
  }
  const userIds = employees.map((e) => e.id);

  const [availabilityConstraints, crossStoreShifts, traffic, holidays, hoursBankBalances, approvedVacation] =
    await Promise.all([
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
      // Global (storeId: null) + this store's own holidays — no date filter
      // needed, the list is tiny and recurring holidays have no fixed year.
      prisma.holiday.findMany({
        where: { OR: [{ storeId: null }, { storeId }] },
        select: { date: true, recurring: true, storeId: true },
      }),
      // Confirmed balance per employee, fed to the engine as a soft scoring
      // signal (user request 2026-07-14): spread extra/overtime hours away from
      // whoever already has the most banked, instead of always the same people.
      getHoursBankBalances(employees),
      // Only APPROVED vacation requests block scheduling (user decision
      // 2026-07-16) — PENDING/REJECTED ones have no operational effect yet.
      getApprovedVacationConstraints(userIds, weekStart, weekEnd),
    ]);
  const constraints = [...availabilityConstraints, ...approvedVacation];

  // Preserve mode (user request 2026-07-14, backlog item "geração parcial/
  // assistida"): seed the engine with what's already assigned this week so it
  // only fills what's missing instead of wiping manual edits. A shift whose
  // user isn't home-roster here is a manual cross-store loan (§6.5) — the
  // engine never manages those, so its rank travels along explicitly instead
  // of being looked up in `employees`.
  let existingAssignments: EngineInput["existingAssignments"] = [];
  if (mode === "preserve" && existing) {
    const priorAssigned = await prisma.shift.findMany({
      where: { scheduleId: existing.id, userId: { not: null } },
    });
    const rankById = new Map(employees.map((e) => [e.id, e.rank]));
    const borrowedIds = [
      ...new Set(priorAssigned.map((s) => s.userId as string).filter((id) => !rankById.has(id))),
    ];
    if (borrowedIds.length > 0) {
      const borrowed = await prisma.user.findMany({ where: { id: { in: borrowedIds } } });
      for (const b of borrowed) rankById.set(b.id, b.rank);
    }
    existingAssignments = priorAssigned.flatMap((s) => {
      const rank = rankById.get(s.userId as string);
      if (!rank) return []; // defensive: the user row no longer exists
      return toBlockRanges(weekStart, s.startsAt, s.endsAt).map((range) => ({
        ...range,
        userId: s.userId as string,
        rank,
      }));
    });
  }

  // A holiday demands staffing "like a weekend day" (user decision
  // 2026-07-14): reuse the store's Saturday traffic curve for that calendar
  // date instead of the actual weekday's. See lib/holidays.ts — this never
  // touches lib/engine/, which stays traffic-data-driven as before.
  // Derived, not echoed from the form: parseWeekParam snapped it to Monday.
  const weekStartIso = formatWeekParam(weekStart);
  const engineStore: EngineStore = {
    id: store.id,
    openTime: store.openTime,
    closeTime: store.closeTime,
    minStaffCapacity: store.minStaffCapacity,
    peakStaffCapacity: store.peakStaffCapacity,
    peakTrafficRatio: store.peakTrafficRatio,
    minShiftMinutes: store.minShiftMinutes,
  };

  const parsedTraffic = traffic ? parseTrafficPattern(traffic.data) : null;
  const holidayDays = holidayDayIndexes(holidays, weekStart, storeId);
  let engineTraffic = parsedTraffic ? applyHolidayTraffic(parsedTraffic, holidayDays) : null;

  // Coastal Heuristics (opt-in per store, user decision 2026-07-14): nudge the
  // day's traffic curve from next week's forecast before the engine ever sees
  // it. Reshapes the *deviation* from each day's own mean rather than scaling
  // every block uniformly — engine/demand.ts normalizes peak detection per
  // day, so a uniform scale would cancel out and never change the generated
  // schedule. lib/engine/ stays untouched; see lib/weather/modifiers.ts.
  const weatherLogs: string[] = [];
  if (store.weatherAdjustmentEnabled) {
    if (engineTraffic) {
      const { forecast } = await fetchWeeklyWeather(weekStartIso);
      const weatherResult = applyWeatherModifiers(
        engineTraffic,
        forecast,
        todayLocalIsoDate(),
        weekStartIso,
        engineStore,
      );
      engineTraffic = weatherResult.modifiedTraffic;
      weatherLogs.push(...weatherResult.logs);
    } else {
      weatherLogs.push(dict.actions.weatherSkippedNoTraffic);
    }
  }

  const input: EngineInput = {
    storeId,
    weekStartIso,
    store: engineStore,
    employees: employees.map((e) => ({
      id: e.id,
      name: e.name,
      rank: e.rank,
      weeklyContractHours: e.weeklyContractHours,
      maxDailyHours: e.maxDailyHours,
      hoursBankBalance: hoursBankBalances.get(e.id) ?? 0,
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
    traffic: engineTraffic,
    existingAssignments,
  };

  const result = generateWeekSchedule(input);
  printTrace(result.trace, `Auto-Generate · ${store.name} · week of ${input.weekStartIso}`);

  if (mode === "preserve") {
    // The engine can never produce these hard-rule conflicts on its own
    // (structural guards, PROJECT_CORE.md §3) — any that show up here trace
    // straight back to the seeded manual data, and the solver couldn't repair
    // them (e.g. no free Rank 1 left to anchor a pinned Rank 2). Nothing is
    // written; the caller offers "start fresh" or "keep editing manually".
    const blocking = result.conflicts.filter(
      (c) => c.type === "overlap" || c.type === "rank2_alone" || c.type === "unavailable",
    );
    if (blocking.length > 0) {
      return {
        ok: false,
        message: dict.generate.manualConflictDialog.body,
        manualConflict: true,
      };
    }
  }

  await prisma.$transaction(async (tx) => {
    const schedule = await tx.schedule.upsert({
      where: { storeId_weekStart: { storeId, weekStart } },
      create: { storeId, weekStart, status: ScheduleStatus.DRAFT },
      update: { status: ScheduleStatus.DRAFT, publishedAt: null },
    });
    // Replace wholesale: NULL userIds make the [userId, startsAt, endsAt]
    // unique index non-restrictive for gap rows, so upserting would duplicate.
    // Preserve mode only clears gaps + this store's own roster — a manually
    // loaned shift from another store's employee (§6.5) is left untouched,
    // since the engine never manages or re-emits it (see existingAssignments
    // above).
    await tx.shift.deleteMany({
      where:
        mode === "preserve"
          ? { scheduleId: schedule.id, OR: [{ userId: null }, { userId: { in: userIds } }] }
          : { scheduleId: schedule.id },
    });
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
  const message =
    mode === "preserve"
      ? stats.gapCount > 0
        ? dict.actions.generatedPreserveGaps
        : dict.actions.generatedPreserveFull
      : stats.gapCount > 0
        ? dict.actions.generatedGaps
        : dict.actions.generatedFull;
  return {
    ok: true,
    message,
    summary: {
      shifts: stats.assignedShifts,
      hours: Math.round(stats.assignedHours * 10) / 10,
      gaps: stats.gapCount,
      gapHours: Math.round(stats.gapHours * 10) / 10,
      conflicts: result.conflicts.length,
      coveragePercent: Math.round(stats.coverageRatio * 100),
      warnings: [...stats.warnings, ...weatherLogs],
    },
  };
}

// ---------------------------------------------------------------------------
// Phase 4.1 — manual editing (direct create / edit / delete of a shift).
// Called directly from client components (not <form>), so they take typed
// arguments and return a typed result the caller reconciles optimistically.
// The engine is never touched; the read path re-derives all conflicts.
// ---------------------------------------------------------------------------

export interface MutationResult {
  ok: boolean;
  message: string;
}

/** PostgreSQL unique-violation (Shift @@unique([userId, startsAt, endsAt])). */
function isUniqueViolation(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === "P2002"
  );
}

/** The role labels the manual editor offers — mirrors `roleLabelForBlock`. */
const ROLE_LABELS = ["Opening", "Midday", "Closing"] as const;

/** Shared time+role fields for the create/edit editors (30-min grid units). */
const shiftTimingFields = {
  startMinutes: z.number().int().min(0).max(1439).multipleOf(30),
  endMinutes: z.number().int().min(30).max(1440).multipleOf(30),
  role: z.enum(ROLE_LABELS),
};
const endAfterStart = (d: { startMinutes: number; endMinutes: number }) =>
  d.endMinutes > d.startMinutes;

/**
 * Creates a new assigned shift from the click-to-create editor. A week with no
 * Schedule row yet gets a DRAFT one on this first manual edit (an empty week is
 * legal until then). Over-filling a day (a 3rd shift, §6.2) is intentionally
 * allowed — the read path flags it as `too_many_shifts` rather than blocking.
 */
export async function createShift(input: {
  storeId: string;
  week: string;
  userId: string;
  dayIndex: number;
  startMinutes: number;
  endMinutes: number;
  role: (typeof ROLE_LABELS)[number];
}): Promise<MutationResult> {
  const { dict } = await getT();
  const createShiftSchema = z
    .object({
      storeId: z.string().min(1),
      week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      userId: z.string().min(1),
      dayIndex: z.number().int().min(0).max(6),
      ...shiftTimingFields,
    })
    .refine(endAfterStart, { message: dict.actions.endAfterStart, path: ["endMinutes"] });

  const parsed = createShiftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidShiftDetails };
  const { storeId, week, userId, dayIndex, startMinutes, endMinutes, role } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canEditSchedule(user, storeId)) {
    return { ok: false, message: dict.actions.noPermissionEditSchedule };
  }

  const weekStart = parseWeekParam(week);
  if (!weekStart) return { ok: false, message: dict.actions.invalidWeek };

  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  const employee = await prisma.user.findUnique({ where: { id: userId } });
  if (!employee) return { ok: false, message: dict.actions.employeeNotFound };

  // A DRAFT Schedule row must exist to hang the shift on; create one on the
  // first manual edit of an untouched week. A PUBLISHED week is read-only.
  const existing = await prisma.schedule.findUnique({
    where: { storeId_weekStart: { storeId, weekStart } },
  });
  if (existing?.status === ScheduleStatus.PUBLISHED) {
    return { ok: false, message: dict.actions.weekPublishedEditFirst };
  }
  const schedule =
    existing ??
    (await prisma.schedule.upsert({
      where: { storeId_weekStart: { storeId, weekStart } },
      create: { storeId, weekStart, status: ScheduleStatus.DRAFT },
      update: {},
    }));

  const startsAt = dateAtMinutes(weekStart, dayIndex, startMinutes);
  const endsAt = dateAtMinutes(weekStart, dayIndex, endMinutes);

  try {
    await prisma.shift.create({
      data: { scheduleId: schedule.id, storeId, userId, startsAt, endsAt, roleLabel: role },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { ok: false, message: dict.actions.shiftTimeConflict };
    }
    throw err;
  }

  revalidatePath("/");
  return { ok: true, message: dict.actions.shiftAdded };
}

/**
 * Edits an existing assigned shift's time and role in place (click-to-edit).
 * The employee and day are unchanged — only the clock times and label move.
 */
export async function updateShift(input: {
  shiftId: string;
  storeId: string;
  week: string;
  startMinutes: number;
  endMinutes: number;
  role: (typeof ROLE_LABELS)[number];
}): Promise<MutationResult> {
  const { dict } = await getT();
  const updateShiftSchema = z
    .object({
      shiftId: z.string().min(1),
      storeId: z.string().min(1),
      week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      ...shiftTimingFields,
    })
    .refine(endAfterStart, { message: dict.actions.endAfterStart, path: ["endMinutes"] });

  const parsed = updateShiftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidShiftDetails };
  const { shiftId, storeId, week, startMinutes, endMinutes, role } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canEditSchedule(user, storeId)) {
    return { ok: false, message: dict.actions.noPermissionEditSchedule };
  }

  const weekStart = parseWeekParam(week);
  if (!weekStart) return { ok: false, message: dict.actions.invalidWeek };

  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: { schedule: true },
  });
  if (!shift || shift.storeId !== storeId) return { ok: false, message: dict.actions.shiftNotFound };
  if (shift.userId === null) return { ok: false, message: dict.actions.slotNotAssigned };
  if (formatWeekParam(shift.schedule.weekStart) !== week) {
    return { ok: false, message: dict.actions.shiftNotInVisibleWeek };
  }
  if (shift.schedule.status === ScheduleStatus.PUBLISHED) {
    return { ok: false, message: dict.actions.weekPublishedEditFirst };
  }

  // Keep the shift on its current day; only the times within it change.
  const dayIndex = dayIndexOf(weekStart, shift.startsAt);
  const startsAt = dateAtMinutes(weekStart, dayIndex, startMinutes);
  const endsAt = dateAtMinutes(weekStart, dayIndex, endMinutes);

  try {
    await prisma.shift.update({
      where: { id: shiftId },
      data: { startsAt, endsAt, roleLabel: role },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { ok: false, message: dict.actions.shiftTimeConflict };
    }
    throw err;
  }

  revalidatePath("/");
  return { ok: true, message: dict.actions.shiftUpdated };
}

const deleteShiftSchema = z.object({
  shiftId: z.string().min(1),
  storeId: z.string().min(1),
  week: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

/** Removes a shift from the visible DRAFT week (the editor's red Delete). */
export async function deleteShift(
  input: z.infer<typeof deleteShiftSchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = deleteShiftSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidDeleteRequest };
  const { shiftId, storeId, week } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canEditSchedule(user, storeId)) {
    return { ok: false, message: dict.actions.noPermissionEditSchedule };
  }

  const weekStart = parseWeekParam(week);
  if (!weekStart) return { ok: false, message: dict.actions.invalidWeek };

  const shift = await prisma.shift.findUnique({
    where: { id: shiftId },
    include: { schedule: true },
  });
  if (!shift || shift.storeId !== storeId) return { ok: false, message: dict.actions.shiftNotFound };
  if (formatWeekParam(shift.schedule.weekStart) !== week) {
    return { ok: false, message: dict.actions.shiftNotInVisibleWeek };
  }
  if (shift.schedule.status === ScheduleStatus.PUBLISHED) {
    return { ok: false, message: dict.actions.weekPublishedEditFirst };
  }

  await prisma.shift.delete({ where: { id: shiftId } });

  revalidatePath("/");
  return { ok: true, message: dict.actions.shiftRemoved };
}

// ---------------------------------------------------------------------------
// Step 4.3 — per-store scheduling parameters (Settings screen).
// ---------------------------------------------------------------------------

export interface SettingsState {
  ok: boolean;
  message: string;
}

/** Limits/semantics pinned in HANDOVER_FASE4.md §6 "Passo 4.3" — do not change
 *  without confirming with the user (peak normalization is per-day on
 *  purpose; see the store schema comments). */
function buildStoreSettingsSchema(dict: Dictionary) {
  return z
    .object({
      storeId: z.string().min(1),
      minStaffCapacity: z.coerce.number().min(0, dict.actions.minCapacityNegative),
      peakStaffCapacity: z.coerce.number().min(0, dict.actions.peakCapacityNegative),
      peakTrafficRatio: z.coerce.number().gt(1, dict.actions.peakRatioGreaterThanOne),
      minShiftMinutes: z.coerce
        .number()
        .int()
        .min(30, dict.actions.minShiftAtLeast30)
        .multipleOf(30, dict.actions.minShiftMultipleOf30),
      weatherAdjustmentEnabled: z.boolean(),
    })
    .refine((data) => data.peakStaffCapacity >= data.minStaffCapacity, {
      message: dict.actions.peakMustBeAtLeastMin,
      path: ["peakStaffCapacity"],
    });
}

/**
 * Saves the four per-store scheduling parameters (Store.minStaffCapacity,
 * peakStaffCapacity, peakTrafficRatio, minShiftMinutes). Read by the engine
 * on the next Auto-Generate — this action never touches lib/engine/.
 */
export async function updateStoreSettings(
  _prevState: SettingsState | null,
  formData: FormData,
): Promise<SettingsState> {
  const { dict } = await getT();
  const parsed = buildStoreSettingsSchema(dict).safeParse({
    storeId: formData.get("storeId"),
    minStaffCapacity: formData.get("minStaffCapacity"),
    peakStaffCapacity: formData.get("peakStaffCapacity"),
    peakTrafficRatio: formData.get("peakTrafficRatio"),
    minShiftMinutes: formData.get("minShiftMinutes"),
    weatherAdjustmentEnabled: formData.get("weatherAdjustmentEnabled") === "on",
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidSettings };
  }
  const { storeId, ...values } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canConfigureStore(user, storeId)) {
    return { ok: false, message: dict.actions.noPermissionChangeSettings };
  }

  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  await prisma.store.update({ where: { id: storeId }, data: values });

  revalidatePath("/settings");
  revalidatePath("/");
  return { ok: true, message: dict.actions.settingsSaved };
}

// ---------------------------------------------------------------------------
// Holidays panel (Settings screen) — user decision 2026-07-14: a holiday
// raises staffing needs like a weekend day. `generateSchedule` above applies
// the actual traffic swap; these two actions only manage the Holiday rows.
// ADMIN may add/remove a global (storeId: null) holiday, applying to every
// store; MANAGER may only manage holidays scoped to their own store — same
// split as canManageStores vs canConfigureStore (see lib/authz.ts).
// ---------------------------------------------------------------------------

function buildCreateHolidaySchema(dict: Dictionary) {
  return z.object({
    storeId: z.string().min(1),
    scope: z.enum(["global", "store"]),
    name: z.string().trim().min(1, dict.actions.nameRequired).max(120, dict.actions.nameTooLong),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, dict.actions.enterValidDate),
    recurring: z.boolean(),
  });
}

export async function createHoliday(
  _prevState: MutationResult | null,
  formData: FormData,
): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = buildCreateHolidaySchema(dict).safeParse({
    storeId: formData.get("storeId"),
    scope: formData.get("scope"),
    name: formData.get("name"),
    date: formData.get("date"),
    recurring: formData.get("recurring") === "on",
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidHoliday };
  }
  const { storeId, scope, name, date, recurring } = parsed.data;
  const targetStoreId = scope === "global" ? null : storeId;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canManageHolidays(user, targetStoreId)) {
    return { ok: false, message: dict.actions.noPermissionAddHoliday };
  }

  // Not a DB unique constraint (storeId is nullable and Postgres doesn't
  // collide NULLs in a unique index) — the duplicate check is done here.
  const existing = await prisma.holiday.findFirst({
    where: { storeId: targetStoreId, date: isoDateToUTC(date) },
  });
  if (existing) {
    return { ok: false, message: dict.actions.holidayDateExists };
  }

  await prisma.holiday.create({
    data: { storeId: targetStoreId, name, date: isoDateToUTC(date), recurring },
  });

  revalidatePath("/settings");
  return { ok: true, message: dict.actions.holidayAdded };
}

const deleteHolidaySchema = z.object({ id: z.string().min(1) });

export async function deleteHoliday(
  input: z.infer<typeof deleteHolidaySchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = deleteHolidaySchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidRequest };

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const holiday = await prisma.holiday.findUnique({ where: { id: parsed.data.id } });
  if (!holiday) return { ok: true, message: dict.actions.holidayRemoved };
  if (!canManageHolidays(user, holiday.storeId)) {
    return { ok: false, message: dict.actions.noPermissionRemoveHoliday };
  }

  await prisma.holiday.delete({ where: { id: holiday.id } });
  revalidatePath("/settings");
  return { ok: true, message: dict.actions.holidayRemoved };
}

const nagerHolidaySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  localName: z.string(),
  /** True when this holiday falls on the same month/day every year. Maps
   *  directly onto our Holiday.recurring — movable holidays (Easter, Sexta-
   *  feira Santa) come back `false` and must be re-synced/re-entered yearly. */
  fixed: z.boolean(),
});
const nagerHolidaysSchema = z.array(nagerHolidaySchema);

/**
 * Imports Portugal's public holidays for `year` (default: current year) from
 * the free Nager.Date API as global (storeId: null) Holiday rows. ADMIN-only,
 * same jurisdiction as any other global holiday (canManageHolidays(user, null)).
 * Not a DB unique constraint (storeId is nullable — see createHoliday above),
 * so duplicates are prevented here by skipping dates that already have a
 * global holiday row, making repeat clicks a no-op instead of creating copies.
 */
export async function syncNationalHolidays(
  input: { year?: number } = {},
): Promise<MutationResult> {
  const { dict } = await getT();
  const year = Number.isInteger(input.year) ? (input.year as number) : new Date().getUTCFullYear();
  if (year < 2000 || year > 2100) return { ok: false, message: dict.actions.invalidRequest };

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canManageHolidays(user, null)) {
    return { ok: false, message: dict.actions.noPermissionAddHoliday };
  }

  let apiHolidays: z.infer<typeof nagerHolidaysSchema>;
  try {
    const res = await fetch(`https://date.nager.at/api/v3/PublicHolidays/${year}/PT`);
    if (!res.ok) throw new Error(`Nager API returned ${res.status}`);
    const parsed = nagerHolidaysSchema.safeParse(await res.json());
    if (!parsed.success) throw new Error("Unexpected Nager API response shape");
    apiHolidays = parsed.data;
  } catch {
    return { ok: false, message: dict.actions.holidaySyncFailed };
  }

  const existing = await prisma.holiday.findMany({
    where: {
      storeId: null,
      date: { gte: isoDateToUTC(`${year}-01-01`), lte: isoDateToUTC(`${year}-12-31`) },
    },
    select: { date: true },
  });
  const existingDates = new Set(existing.map((h) => formatWeekParam(h.date)));
  const toCreate = apiHolidays.filter((h) => !existingDates.has(h.date));

  if (toCreate.length > 0) {
    await prisma.holiday.createMany({
      data: toCreate.map((h) => ({
        storeId: null,
        name: h.localName,
        date: isoDateToUTC(h.date),
        recurring: h.fixed,
      })),
    });
  }

  revalidatePath("/settings");
  return { ok: true, message: dict.holidays.syncSuccess(toCreate.length) };
}

// ---------------------------------------------------------------------------
// Stores screen — create/edit store identity and operating hours (PRD §3.1:
// Admin "Criação/Edição de Lojas"). ADMIN-only. Scheduling parameters
// (minStaffCapacity, etc.) stay on the Settings screen; roster/manager
// assignment stays on the Employees screen — this only owns name + hours.
// ---------------------------------------------------------------------------

const HHMM_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function buildStoreCoreFields(dict: Dictionary) {
  return {
    name: z.string().trim().min(1, dict.actions.nameRequired).max(120, dict.actions.nameTooLong),
    openTime: z.string().regex(HHMM_REGEX, dict.actions.enterValidOpenTime),
    closeTime: z.string().regex(HHMM_REGEX, dict.actions.enterValidCloseTime),
  };
}
const closeAfterOpen = (d: { openTime: string; closeTime: string }) =>
  parseHHmm(d.closeTime) > parseHHmm(d.openTime);

/**
 * Creates a new store. Scheduling parameters (minStaffCapacity,
 * peakStaffCapacity, peakTrafficRatio, minShiftMinutes) start at the schema
 * defaults — tune them on the Settings screen once the store exists.
 */
export async function createStore(input: {
  name: string;
  openTime: string;
  closeTime: string;
}): Promise<MutationResult> {
  const { dict } = await getT();
  const createStoreSchema = z
    .object(buildStoreCoreFields(dict))
    .refine(closeAfterOpen, { message: dict.actions.closingAfterOpening, path: ["closeTime"] });

  const parsed = createStoreSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidStoreDetails };
  }

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canManageStores(user)) {
    return { ok: false, message: dict.actions.noPermissionCreateStores };
  }

  const { name, openTime, closeTime } = parsed.data;
  await prisma.store.create({ data: { name, openTime, closeTime } });

  revalidatePath("/stores");
  return { ok: true, message: dict.actions.storeCreated };
}

/** Updates a store's name and operating hours. */
export async function updateStore(input: {
  storeId: string;
  name: string;
  openTime: string;
  closeTime: string;
}): Promise<MutationResult> {
  const { dict } = await getT();
  const updateStoreSchema = z
    .object({ storeId: z.string().min(1), ...buildStoreCoreFields(dict) })
    .refine(closeAfterOpen, { message: dict.actions.closingAfterOpening, path: ["closeTime"] });

  const parsed = updateStoreSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidStoreDetails };
  }
  const { storeId, name, openTime, closeTime } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canManageStores(user)) {
    return { ok: false, message: dict.actions.noPermissionEditStores };
  }

  const store = await prisma.store.findUnique({ where: { id: storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  await prisma.store.update({ where: { id: storeId }, data: { name, openTime, closeTime } });

  revalidatePath("/stores");
  revalidatePath("/settings");
  revalidatePath("/employees");
  revalidatePath("/");
  return { ok: true, message: dict.actions.storeUpdated };
}

// ---------------------------------------------------------------------------
// Employees screen — edit a roster member's record. Called directly from the
// client editor (typed args, not FormData), like the manual shift editors.
// RBAC: an ADMIN may edit anyone and every field; a MANAGER may edit only
// staff homed at their own store, and may NOT change role or home store (those
// are privilege/org-structure changes). No one may change their own role.
// ---------------------------------------------------------------------------

function buildUpdateEmployeeSchema(dict: Dictionary) {
  return z.object({
    userId: z.string().min(1),
    name: z.string().trim().min(1, dict.actions.nameRequired).max(120, dict.actions.nameTooLong),
    // Case is preserved (not lower-cased): lib/auth.ts links a Clerk identity to
    // this row by exact email match on first sign-in, so normalizing case here
    // could break that link for a not-yet-linked employee.
    email: z.string().trim().email(dict.actions.enterValidEmail).max(200),
    role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE", "HR"]),
    rank: z.enum(["RANK_1", "RANK_2"]),
    contractType: z.enum(["FULL_TIME", "PART_TIME"]),
    weeklyContractHours: z.coerce
      .number()
      .int(dict.actions.weeklyHoursWholeNumber)
      .min(1, dict.actions.weeklyHoursAtLeast1)
      .max(80, dict.actions.weeklyHoursMax80),
    maxDailyHours: z.coerce
      .number()
      .int(dict.actions.maxDailyWholeNumber)
      .min(1, dict.actions.maxDailyAtLeast1)
      .max(24, dict.actions.maxDailyMax24),
    /** Home store (always set here — every roster member is homed at a store). */
    homeStoreId: z.string().min(1, dict.actions.pickHomeStore),
  });
}

/**
 * Updates one employee's roster record. All the scheduling-relevant parameters
 * (rank, contract type, weekly/daily hours) are read by the engine on the next
 * Auto-Generate — this action never touches lib/engine/. Email is stored
 * lower-cased and must stay unique across users (Clerk links to the roster by
 * email on first sign-in).
 */
export async function updateEmployee(input: {
  userId: string;
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE" | "HR";
  rank: "RANK_1" | "RANK_2";
  contractType: "FULL_TIME" | "PART_TIME";
  weeklyContractHours: number;
  maxDailyHours: number;
  homeStoreId: string;
}): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = buildUpdateEmployeeSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidEmployeeDetails };
  }
  const { userId, name, email, role, rank, contractType, weeklyContractHours, maxDailyHours, homeStoreId } =
    parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const employee = await prisma.user.findUnique({ where: { id: userId } });
  if (!employee) return { ok: false, message: dict.actions.employeeNotFound };

  // Who may touch this row at all (ADMIN anywhere; MANAGER own-store only).
  if (!canManageEmployee(user, employee.homeStoreId)) {
    return { ok: false, message: dict.actions.noPermissionEditEmployee };
  }

  const admin = isAdmin(user);

  // Role and home store are ADMIN-only. A MANAGER's editor never renders those
  // fields, so it round-trips the current values; reject if they were forged.
  if (!admin && (role !== employee.role || homeStoreId !== employee.homeStoreId)) {
    return { ok: false, message: dict.actions.onlyAdminChangeRoleOrStore };
  }
  // Defense in depth: a MANAGER can only ever keep staff within their store.
  if (!admin && !canViewStore(user, homeStoreId)) {
    return { ok: false, message: dict.actions.onlyManageOwnStore };
  }
  // Guard against self-lockout: no one may demote/alter their own role.
  if (userId === user.id && role !== user.role) {
    return { ok: false, message: dict.actions.cantChangeOwnRole };
  }

  // The target home store must exist (an ADMIN may reassign across stores).
  const store = await prisma.store.findUnique({ where: { id: homeStoreId } });
  if (!store) return { ok: false, message: dict.actions.homeStoreNotFound };

  try {
    await prisma.user.update({
      where: { id: userId },
      data: {
        name,
        email,
        role: role as UserRole,
        rank: rank as Rank,
        contractType: contractType as ContractType,
        weeklyContractHours,
        maxDailyHours,
        homeStoreId,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { ok: false, message: dict.actions.emailAlreadyUsed };
    }
    throw err;
  }

  revalidatePath("/employees");
  revalidatePath("/");
  return { ok: true, message: dict.actions.employeeUpdated };
}

// ---------------------------------------------------------------------------
// Onboarding — creates a brand-new roster row (Employees screen's "create"
// counterpart to updateEmployee's "edit"). RBAC via canOnboardEmployees/
// rolesAssignableBy (lib/authz.ts): ADMIN may create anyone; HR only
// EMPLOYEE/MANAGER, never ADMIN/HR itself. No Clerk call here — this only
// pre-provisions the User row; the new hire links to their Clerk identity
// lazily by email on first sign-in, same as every other seeded employee
// (lib/auth.ts). EMPLOYEE/MANAGER always need a home store (schedulable
// staff); ADMIN/HR are global, so their home store is always null regardless
// of what the client sends.
// ---------------------------------------------------------------------------

function buildCreateEmployeeSchema(dict: Dictionary) {
  return z.object({
    name: z.string().trim().min(1, dict.actions.nameRequired).max(120, dict.actions.nameTooLong),
    email: z.string().trim().email(dict.actions.enterValidEmail).max(200),
    role: z.enum(["ADMIN", "MANAGER", "EMPLOYEE", "HR"]),
    rank: z.enum(["RANK_1", "RANK_2"]),
    contractType: z.enum(["FULL_TIME", "PART_TIME"]),
    weeklyContractHours: z.coerce
      .number()
      .int(dict.actions.weeklyHoursWholeNumber)
      .min(1, dict.actions.weeklyHoursAtLeast1)
      .max(80, dict.actions.weeklyHoursMax80),
    maxDailyHours: z.coerce
      .number()
      .int(dict.actions.maxDailyWholeNumber)
      .min(1, dict.actions.maxDailyAtLeast1)
      .max(24, dict.actions.maxDailyMax24),
    homeStoreId: z.string().nullable(),
  });
}

/** Creates a new pre-provisioned roster row (see the section header above). */
export async function createEmployee(input: {
  name: string;
  email: string;
  role: "ADMIN" | "MANAGER" | "EMPLOYEE" | "HR";
  rank: "RANK_1" | "RANK_2";
  contractType: "FULL_TIME" | "PART_TIME";
  weeklyContractHours: number;
  maxDailyHours: number;
  homeStoreId: string | null;
}): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = buildCreateEmployeeSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidEmployeeDetails };
  }
  const { name, email, role, rank, contractType, weeklyContractHours, maxDailyHours, homeStoreId } =
    parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canOnboardEmployees(user)) {
    return { ok: false, message: dict.actions.noPermissionOnboardEmployees };
  }

  // Defense in depth: never trust the client's role list — re-check against
  // the same policy the form's role picker was built from.
  if (!rolesAssignableBy(user).includes(role)) {
    return { ok: false, message: dict.actions.roleNotAllowed };
  }

  const needsHomeStore = role === "EMPLOYEE" || role === "MANAGER";
  if (needsHomeStore && !homeStoreId) {
    return { ok: false, message: dict.actions.pickHomeStore };
  }
  // ADMIN/HR are global roles (like the seeded admin account) — force null
  // regardless of what a forged request sent for homeStoreId.
  const finalHomeStoreId = needsHomeStore ? homeStoreId : null;
  if (finalHomeStoreId) {
    const store = await prisma.store.findUnique({ where: { id: finalHomeStoreId } });
    if (!store) return { ok: false, message: dict.actions.homeStoreNotFound };
  }

  try {
    await prisma.user.create({
      data: {
        name,
        email,
        role: role as UserRole,
        rank: rank as Rank,
        contractType: contractType as ContractType,
        weeklyContractHours,
        maxDailyHours,
        homeStoreId: finalHomeStoreId,
      },
    });
  } catch (err) {
    if (isUniqueViolation(err)) {
      return { ok: false, message: dict.actions.emailAlreadyUsed };
    }
    throw err;
  }

  revalidatePath("/employees");
  revalidatePath("/");
  return { ok: true, message: dict.actions.employeeCreated(name) };
}

// ---------------------------------------------------------------------------
// Phase 5.3 — employee self-service: submit/withdraw one's OWN availability
// constraints (PRD §3 employee scope). The owner is always taken from the
// session (never from the form/input), so a user can only ever touch their
// own records regardless of what they send.
// ---------------------------------------------------------------------------

function buildSubmitConstraintSchema(dict: Dictionary) {
  return z
    .object({
      type: z.enum(["SICK_LEAVE", "VACATION", "APPOINTMENT", "CONTRACTUAL", "OTHER"]),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, dict.actions.pickStartDate),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, dict.actions.pickEndDate),
      reason: z.string().trim().max(200, dict.actions.reasonTooLong).optional(),
    })
    .refine((d) => d.endDate >= d.startDate, {
      message: dict.actions.endDateBeforeStart,
      path: ["endDate"],
    });
}

/**
 * Records a whole-day availability constraint for the signed-in user. The
 * window is [startDate 00:00, endDate+1 00:00) in the project's "UTC as wall
 * time" convention, so a single day spans that full day. The engine reads
 * these on the next Auto-Generate; the read-path validator also re-flags any
 * existing shift that now intersects an absence (`unavailable`).
 */
export async function submitAvailabilityConstraint(
  _prevState: MutationResult | null,
  formData: FormData,
): Promise<MutationResult> {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const parsed = buildSubmitConstraintSchema(dict).safeParse({
    type: formData.get("type"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidRequest };
  }
  const { type, startDate, endDate, reason } = parsed.data;

  await prisma.availabilityConstraint.create({
    data: {
      userId: user.id, // from the session — never trust an input userId
      type: type as ConstraintType,
      startsAt: isoDateToUTC(startDate),
      endsAt: addDaysUTC(isoDateToUTC(endDate), 1),
      reason: reason && reason.length > 0 ? reason : null,
    },
  });

  revalidatePath("/availability");
  revalidatePath("/");
  return { ok: true, message: dict.actions.availabilitySubmitted };
}

const deleteConstraintSchema = z.object({ id: z.string().min(1) });

/**
 * Withdraws one of the caller's own constraints. Ownership is enforced in the
 * query itself (`where: { id, userId }`): a constraint belonging to anyone
 * else matches nothing and is left untouched.
 */
export async function deleteAvailabilityConstraint(
  input: z.infer<typeof deleteConstraintSchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const parsed = deleteConstraintSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidRequest };

  const result = await prisma.availabilityConstraint.deleteMany({
    where: { id: parsed.data.id, userId: user.id },
  });
  if (result.count === 0) return { ok: false, message: dict.actions.entryNotFound };

  revalidatePath("/availability");
  revalidatePath("/");
  return { ok: true, message: dict.actions.entryRemoved };
}

// ---------------------------------------------------------------------------
// Vacation requests (user decision 2026-07-16). A request goes through a
// PENDING → APPROVED/REJECTED workflow, decided by the requester's home-store
// manager (or an ADMIN) — unlike submitAvailabilityConstraint above, which
// takes effect immediately. HR/ADMIN separately configure each employee's
// annual allowance (a quota for the balance display, not a submission gate).
// Once APPROVED, a request also blocks scheduling — see
// lib/vacation-data.ts::getApprovedVacationConstraints, wired into
// generateSchedule above and lib/schedule-data.ts's read-path validator.
// ---------------------------------------------------------------------------

function buildSubmitVacationSchema(dict: Dictionary) {
  return z
    .object({
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, dict.actions.pickStartDate),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, dict.actions.pickEndDate),
      reason: z.string().trim().max(200, dict.actions.reasonTooLong).optional(),
    })
    .refine((d) => d.endDate >= d.startDate, {
      message: dict.actions.endDateBeforeStart,
      path: ["endDate"],
    });
}

/**
 * Submits a vacation request for the signed-in user. The approving store is
 * always the requester's CURRENT home store, read fresh from the session
 * user (never a client-supplied value) — this is what routes the request to
 * that store's manager. A user with no home store yet can't submit (the page
 * shows the "choose a store" notice instead; see setMyHomeStoreForVacation
 * below) — re-checked here defensively.
 */
export async function submitVacationRequest(
  _prevState: MutationResult | null,
  formData: FormData,
): Promise<MutationResult> {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!user.homeStoreId) return { ok: false, message: dict.actions.noHomeStoreForVacation };

  const parsed = buildSubmitVacationSchema(dict).safeParse({
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    reason: formData.get("reason") || undefined,
  });
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidRequest };
  }
  const { startDate, endDate, reason } = parsed.data;

  await prisma.vacationRequest.create({
    data: {
      userId: user.id, // from the session — never trust an input userId
      storeId: user.homeStoreId,
      startsAt: isoDateToUTC(startDate),
      endsAt: addDaysUTC(isoDateToUTC(endDate), 1),
      reason: reason && reason.length > 0 ? reason : null,
    },
  });

  revalidatePath("/vacation");
  revalidatePath("/");
  return { ok: true, message: dict.actions.vacationRequestSubmitted };
}

const withdrawVacationSchema = z.object({ id: z.string().min(1) });

/**
 * Withdraws one of the caller's own PENDING requests. Once reviewed
 * (approved or rejected) the decision is final — the employee can no longer
 * pull it back themselves. Ownership + status are enforced in the query
 * itself: a request belonging to someone else, or already reviewed, matches
 * nothing and is left untouched.
 */
export async function withdrawVacationRequest(
  input: z.infer<typeof withdrawVacationSchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const parsed = withdrawVacationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidRequest };

  const result = await prisma.vacationRequest.deleteMany({
    where: { id: parsed.data.id, userId: user.id, status: "PENDING" },
  });
  if (result.count === 0) return { ok: false, message: dict.actions.entryNotFound };

  revalidatePath("/vacation");
  revalidatePath("/");
  return { ok: true, message: dict.actions.entryRemoved };
}

const reviewVacationSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
  reviewNote: z.string().trim().max(200).optional(),
});

/**
 * Approves or rejects a PENDING request. RBAC via canApproveVacation: ADMIN
 * anywhere, MANAGER only their own store — checked against the request's
 * OWN storeId (denormalized from the requester's home store at submission
 * time), re-fetched from the DB rather than trusted from the client.
 */
export async function reviewVacationRequest(
  input: z.infer<typeof reviewVacationSchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = reviewVacationSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidRequest };
  const { id, decision, reviewNote } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };

  const request = await prisma.vacationRequest.findUnique({ where: { id } });
  if (!request) return { ok: false, message: dict.actions.entryNotFound };
  if (!canApproveVacation(user, request.storeId)) {
    return { ok: false, message: dict.actions.noPermissionReviewVacation };
  }
  if (request.status !== "PENDING") {
    return { ok: false, message: dict.actions.vacationAlreadyReviewed };
  }

  await prisma.vacationRequest.update({
    where: { id },
    data: {
      status: decision as VacationRequestStatus,
      reviewNote: reviewNote && reviewNote.length > 0 ? reviewNote : null,
      // Audit metadata (a real instant, not store-local wall time) — same
      // exception as publishSchedule's `publishedAt` above.
      reviewedAt: new Date(),
      reviewedById: user.id,
    },
  });

  revalidatePath("/vacation");
  revalidatePath("/");
  return {
    ok: true,
    message: decision === "APPROVED" ? dict.actions.vacationApproved : dict.actions.vacationRejected,
  };
}

function buildUpdateAllowanceSchema(dict: Dictionary) {
  return z.object({
    userId: z.string().min(1),
    vacationDaysPerYear: z.coerce
      .number()
      .int(dict.actions.vacationAllowanceWholeNumber)
      .min(0, dict.actions.vacationAllowanceNotNegative)
      .max(60, dict.actions.vacationAllowanceMax60),
  });
}

/**
 * Sets one employee's annual vacation-day allowance (user decision
 * 2026-07-16: HR/Admin configure a per-employee quota). Global — not
 * store-scoped, same jurisdiction as onboarding (canManageVacationAllowances).
 */
export async function updateVacationAllowance(input: {
  userId: string;
  vacationDaysPerYear: number;
}): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = buildUpdateAllowanceSchema(dict).safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? dict.actions.invalidVacationAllowance };
  }
  const { userId, vacationDaysPerYear } = parsed.data;

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (!canManageVacationAllowances(user)) {
    return { ok: false, message: dict.actions.noPermissionManageAllowances };
  }

  const employee = await prisma.user.findUnique({ where: { id: userId } });
  if (!employee) return { ok: false, message: dict.actions.employeeNotFound };

  await prisma.user.update({ where: { id: userId }, data: { vacationDaysPerYear } });

  revalidatePath("/vacation");
  return { ok: true, message: dict.actions.vacationAllowanceUpdated };
}

const setHomeStoreSchema = z.object({ storeId: z.string().min(1) });

/**
 * Self-service: lets a user with NO home store yet pick one, purely so their
 * vacation requests have a store to route to for approval (user decision
 * 2026-07-16). Narrowly scoped on purpose — only works while the caller's
 * home store is currently null. Reassigning an already-homed employee to a
 * different store stays an ADMIN/MANAGER action (updateEmployee), never
 * self-service, to avoid this becoming a backdoor around that RBAC.
 */
export async function setMyHomeStoreForVacation(
  input: z.infer<typeof setHomeStoreSchema>,
): Promise<MutationResult> {
  const { dict } = await getT();
  const parsed = setHomeStoreSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: dict.actions.invalidRequest };

  const user = await getCurrentUser();
  if (!user) return { ok: false, message: dict.actions.notAuthenticated };
  if (user.homeStoreId) return { ok: false, message: dict.actions.homeStoreAlreadySet };

  const store = await prisma.store.findUnique({ where: { id: parsed.data.storeId } });
  if (!store) return { ok: false, message: dict.actions.storeNotFound };

  await prisma.user.update({ where: { id: user.id }, data: { homeStoreId: store.id } });

  revalidatePath("/vacation");
  revalidatePath("/");
  return { ok: true, message: dict.actions.homeStoreChosen(store.name) };
}
