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
  endBlockOf,
  formatShiftRange,
  formatWeekLabel,
  formatWeekParam,
  startBlockOf,
} from "@/lib/dates";
import { buildGapEvaluator } from "@/lib/eligibility";
import { translateConflict } from "@/lib/i18n/conflict-messages";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { Locale } from "@/lib/i18n/locales";
import { translateRoleLabel } from "@/lib/i18n/role-labels";
import { initialsOf } from "@/lib/names";
import {
  validateWeek,
  type ValidatorConstraint,
  type ValidatorRank,
} from "@/lib/engine/validation";
import { findExcessDailyShifts, MAX_SHIFTS_PER_DAY } from "@/lib/shift-limits";
import type {
  AccentColor,
  ConflictI18n,
  Employee,
  EmployeeGroup,
  GapCandidate,
  ScheduleStatusView,
  ScheduleViewModel,
  Shift,
  StoreOption,
  ViewConflictType,
  ViewShiftConflict,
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

/** A borrowing candidate from another store, carrying its home store name. */
export type ExternalUserRow = UserRow & { storeName: string };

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
  /** Other stores' employees, offered for borrowing (§6.5, Phase 4.2). */
  externalUsers?: ExternalUserRow[];
  /** Those external users' shifts anywhere this week, for overlap checks. */
  externalShifts?: ShiftRow[];
  /** Those external users' availability constraints this week. */
  externalConstraints?: ValidatorConstraint[];
}

/** The DB has no employee-category field; Rank is the natural grouping. */
function rankGroups(
  dict: Dictionary,
): Record<ValidatorRank, { id: string; label: string; accent: AccentColor }> {
  return {
    RANK_1: { id: "rank-1", label: dict.schedule.seniorsGroup, accent: "tertiary" },
    RANK_2: { id: "rank-2", label: dict.schedule.juniorsGroup, accent: "primary" },
  };
}

/** Virtual row id hosting gap shifts in the grid. */
export const UNASSIGNED_ROW_ID = "unassigned";

function roundToHalf(hours: number): number {
  return Math.round(hours * 2) / 2;
}

/**
 * Higher = more severe; picks the badge icon when a card has several conflicts.
 * Superset of the engine validator's own severity (which can't know about the
 * manual-only `too_many_shifts`), so the merge is done here, not in the engine.
 */
const VIEW_CONFLICT_SEVERITY: Record<ViewConflictType, number> = {
  overlap: 5,
  too_many_shifts: 4,
  rank2_alone: 3,
  unavailable: 2,
  overtime: 1,
};

/** A conflict not yet merged/translated: carries the locale-neutral payload. */
interface MergeableConflict {
  type: ViewConflictType;
  i18n: ConflictI18n;
}

/**
 * Collapses a shift's conflicts (engine-validated + manual) into the single
 * `ViewShiftConflict` the card renders: worst type drives the icon, all
 * messages are joined most-severe first (translated in the viewer's locale).
 */
function mergeConflicts(
  conflicts: MergeableConflict[],
  t: { locale: Locale; dict: Dictionary },
): ViewShiftConflict | undefined {
  if (conflicts.length === 0) return undefined;
  const sorted = [...conflicts].sort(
    (a, b) => VIEW_CONFLICT_SEVERITY[b.type] - VIEW_CONFLICT_SEVERITY[a.type],
  );
  return {
    type: sorted[0].type,
    message: sorted.map((c) => translateConflict(c.i18n, t)).join(" · "),
  };
}

export function buildScheduleViewModel(
  input: ScheduleViewInput,
  t: { locale: Locale; dict: Dictionary },
): ScheduleViewModel {
  const { locale, dict } = t;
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

  const groupMeta = rankGroups(dict);
  const accentByUser = new Map<string, AccentColor>();
  const groups: EmployeeGroup[] = (Object.keys(groupMeta) as ValidatorRank[])
    .map((rank) => {
      const meta = groupMeta[rank];
      const employees: Employee[] = input.users
        .filter((u) => u.rank === rank)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((u) => {
          accentByUser.set(u.id, meta.accent);
          return {
            id: u.id,
            name: u.name,
            role: dict.employees.contractBadge(
              dict.employees.contractLabels[u.contractType],
              u.weeklyContractHours,
            ),
            initials: initialsOf(u.name),
            assignedHours: roundToHalf(hoursByUser.get(u.id) ?? 0),
            contractedHours: u.weeklyContractHours,
          };
        });
      return { ...meta, employees };
    })
    .filter((group) => group.employees.length > 0);

  // Manual-only rule the engine validator doesn't cover: a 3rd shift on one
  // employee's day (§6.2), reachable via click-to-create. Merged with the
  // validator's conflicts per shift.
  const excessByShift = findExcessDailyShifts(input.weekStart, input.shifts);

  // Precompute gap eligibility server-side so §6.1/§6.5 never reach the client.
  const evaluateGap = buildGapEvaluator({
    weekStart: input.weekStart,
    localUsers: [...input.users]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((u) => ({
        id: u.id,
        name: u.name,
        initials: initialsOf(u.name),
        rank: u.rank,
        accent: groupMeta[u.rank].accent,
      })),
    externalUsers: [...(input.externalUsers ?? [])]
      .sort((a, b) => a.storeName.localeCompare(b.storeName) || a.name.localeCompare(b.name))
      .map((u) => ({
        id: u.id,
        name: u.name,
        initials: initialsOf(u.name),
        rank: u.rank,
        accent: groupMeta[u.rank].accent,
        storeName: u.storeName,
      })),
    storeShifts: input.shifts,
    crossStoreShifts: input.crossStoreShifts,
    externalShifts: input.externalShifts ?? [],
    constraints: [...input.constraints, ...(input.externalConstraints ?? [])],
  });

  const shifts: Shift[] = [];
  const unassignedShifts: Shift[] = [];
  const gapCandidates: Record<string, GapCandidate[]> = {};
  const gapCrossStoreCandidates: Record<string, GapCandidate[]> = {};
  const sortedRows = [...input.shifts].sort(
    (a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id),
  );
  for (const row of sortedRows) {
    const dayIndex = dayIndexOf(input.weekStart, row.startsAt);
    if (dayIndex < 0 || dayIndex > 6) continue; // defensive: outside visible week
    const startBlock = startBlockOf(row.startsAt);
    const endBlock = endBlockOf(input.weekStart, row.endsAt, dayIndex);

    if (row.userId === null) {
      unassignedShifts.push({
        id: row.id,
        employeeId: UNASSIGNED_ROW_ID,
        dayIndex,
        startBlock,
        endBlock,
        timeRange: formatShiftRange(row.startsAt, row.endsAt, locale),
        label: row.roleLabel ? translateRoleLabel(row.roleLabel, dict) : dict.schedule.unassignedLabel,
        tone: "warning",
      });
      const gapSet = evaluateGap({ startsAt: row.startsAt, endsAt: row.endsAt });
      gapCandidates[row.id] = gapSet.local;
      gapCrossStoreCandidates[row.id] = gapSet.crossStore;
      continue;
    }

    // Validator conflicts (most-severe first) plus the manual 3rd-shift flag;
    // merged so the badge icon reflects the worst and the tooltip lists all.
    const merged: MergeableConflict[] = [...(conflicts.get(row.id) ?? [])];
    const excessCount = excessByShift.get(row.id);
    if (excessCount !== undefined) {
      merged.push({
        type: "too_many_shifts",
        i18n: { key: "tooManyShifts", count: excessCount, max: MAX_SHIFTS_PER_DAY },
      });
    }
    const conflict = mergeConflicts(merged, t);
    shifts.push({
      id: row.id,
      employeeId: row.userId,
      dayIndex,
      startBlock,
      endBlock,
      timeRange: formatShiftRange(row.startsAt, row.endsAt, locale),
      label: row.roleLabel ? translateRoleLabel(row.roleLabel, dict) : dict.schedule.genericShiftLabel,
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
    weekLabel: formatWeekLabel(input.weekStart, locale),
    days: buildScheduleDays(input.weekStart, input.todayIso, locale),
    groups,
    shifts,
    unassignedShifts,
    gapCandidates,
    gapCrossStoreCandidates,
    status: input.status,
  };
}
