/**
 * Pure mapper: raw DB rows → the presentational view model consumed by the
 * Schedule Builder components. No I/O; conflict computation is delegated to
 * the shared validator so read path and engine agree by construction.
 */

import {
  addDaysUTC,
  buildScheduleDays,
  dayIndexOf,
  durationHours,
  formatShiftRange,
  formatWeekLabel,
  formatWeekParam,
} from "@/lib/dates";
import {
  validateWeek,
  type ValidatorConstraint,
  type ValidatorRank,
} from "@/lib/engine/validation";
import type {
  AccentColor,
  Employee,
  EmployeeGroup,
  ScheduleStatusView,
  ScheduleViewModel,
  Shift,
  StoreOption,
} from "@/lib/types";

// Plain-data row shapes, structurally satisfied by the Prisma models.
export interface UserRow {
  id: string;
  name: string;
  rank: ValidatorRank;
  contractType: "FULL_TIME" | "PART_TIME";
  weeklyContractHours: number;
  maxDailyHours: number;
}

export interface ShiftRow {
  id: string;
  userId: string | null;
  storeId: string;
  startsAt: Date;
  endsAt: Date;
  roleLabel: string | null;
}

export interface ScheduleViewInput {
  stores: StoreOption[];
  storeId: string;
  storeName: string;
  weekStart: Date;
  /** Local calendar date "YYYY-MM-DD" for the "(Today)" column marker. */
  todayIso: string;
  status: ScheduleStatusView;
  users: UserRow[];
  /** This store's shifts for the visible week (assigned + gaps). */
  shifts: ShiftRow[];
  /** The same users' shifts at other stores in the same week (§6.5). */
  crossStoreShifts: ShiftRow[];
  constraints: ValidatorConstraint[];
}

/** The DB has no employee-category field; Rank is the natural grouping. */
const RANK_GROUPS: Record<ValidatorRank, { id: string; label: string; accent: AccentColor }> = {
  RANK_1: { id: "rank-1", label: "Seniors — Rank 1", accent: "tertiary" },
  RANK_2: { id: "rank-2", label: "Juniors — Rank 2", accent: "primary" },
};

/** Virtual row id hosting gap shifts in the grid. */
export const UNASSIGNED_ROW_ID = "unassigned";

function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? "?";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}

function roundToHalf(hours: number): number {
  return Math.round(hours * 2) / 2;
}

export function buildScheduleViewModel(input: ScheduleViewInput): ScheduleViewModel {
  const conflicts = validateWeek({
    weekStart: input.weekStart,
    storeId: input.storeId,
    shifts: input.shifts,
    crossStoreShifts: input.crossStoreShifts,
    users: input.users,
    constraints: input.constraints,
  });

  // Weekly assigned hours per user across ALL stores (contract is per person).
  const hoursByUser = new Map<string, number>();
  for (const shift of [...input.shifts, ...input.crossStoreShifts]) {
    if (!shift.userId) continue;
    hoursByUser.set(
      shift.userId,
      (hoursByUser.get(shift.userId) ?? 0) + durationHours(shift.startsAt, shift.endsAt),
    );
  }

  const accentByUser = new Map<string, AccentColor>();
  const groups: EmployeeGroup[] = (Object.keys(RANK_GROUPS) as ValidatorRank[])
    .map((rank) => {
      const meta = RANK_GROUPS[rank];
      const employees: Employee[] = input.users
        .filter((u) => u.rank === rank)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((u) => {
          accentByUser.set(u.id, meta.accent);
          return {
            id: u.id,
            name: u.name,
            role: `${u.contractType === "FULL_TIME" ? "Full-time" : "Part-time"} · ${u.weeklyContractHours}h/wk`,
            initials: initialsOf(u.name),
            assignedHours: roundToHalf(hoursByUser.get(u.id) ?? 0),
            contractedHours: u.weeklyContractHours,
          };
        });
      return { ...meta, employees };
    })
    .filter((group) => group.employees.length > 0);

  const shifts: Shift[] = [];
  const unassignedShifts: Shift[] = [];
  const sortedRows = [...input.shifts].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id),
  );
  for (const row of sortedRows) {
    const dayIndex = dayIndexOf(input.weekStart, row.startsAt);
    if (dayIndex < 0 || dayIndex > 6) continue; // defensive: outside visible week

    if (row.userId === null) {
      unassignedShifts.push({
        id: row.id,
        employeeId: UNASSIGNED_ROW_ID,
        dayIndex,
        timeRange: formatShiftRange(row.startsAt, row.endsAt),
        label: row.roleLabel ?? "Unassigned",
        tone: "warning",
      });
      continue;
    }

    // Validator returns most-severe first; the badge icon reflects the worst
    // conflict while the tooltip lists every one.
    const shiftConflicts = conflicts.get(row.id);
    const conflict = shiftConflicts && {
      type: shiftConflicts[0].type,
      message: shiftConflicts.map((c) => c.message).join(" · "),
    };
    shifts.push({
      id: row.id,
      employeeId: row.userId,
      dayIndex,
      timeRange: formatShiftRange(row.startsAt, row.endsAt),
      label: row.roleLabel ?? "Shift",
      tone: conflict ? "error" : (accentByUser.get(row.userId) ?? "primary"),
      conflict,
    });
  }

  return {
    stores: input.stores,
    storeId: input.storeId,
    storeName: input.storeName,
    weekParam: formatWeekParam(input.weekStart),
    prevWeekParam: formatWeekParam(addDaysUTC(input.weekStart, -7)),
    nextWeekParam: formatWeekParam(addDaysUTC(input.weekStart, 7)),
    weekLabel: formatWeekLabel(input.weekStart),
    days: buildScheduleDays(input.weekStart, input.todayIso),
    groups,
    shifts,
    unassignedShifts,
    status: input.status,
  };
}
