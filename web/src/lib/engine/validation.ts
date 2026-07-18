/**
 * Shared, pure conflict validator (no I/O).
 *
 * Conflicts are intentionally NOT persisted (the schema stores raw shifts
 * only): this module recomputes them on every read, and the scheduling
 * engine (Phase 3.2) runs the exact same checks as its final pass. That
 * guarantees the UI can never show stale conflict state, and that manual or
 * seeded data is held to the same rules as engine output.
 *
 * All Dates follow the "UTC as wall time" convention from lib/dates.ts.
 */

import {
  BLOCK_MINUTES,
  BLOCKS_PER_DAY,
  DAYS_PER_WEEK,
  dayIndexOf,
  durationHours,
  formatShiftRange,
  formatTime12h,
  minutesIntoDay,
} from "@/lib/dates";
import type { ConflictI18n, ConflictType, ShiftConflict } from "@/lib/types";

// Plain-data inputs, deliberately decoupled from Prisma's generated types so
// the module stays pure and trivially testable. Prisma rows are structurally
// compatible and can be passed as-is.

export type ValidatorRank = "RANK_1" | "RANK_2";

export interface ValidatorUser {
  id: string;
  name: string;
  rank: ValidatorRank;
  weeklyContractHours: number;
  maxDailyHours: number;
}

export interface ValidatorShift {
  id: string;
  userId: string | null;
  storeId: string;
  startsAt: Date;
  endsAt: Date;
}

export interface ValidatorConstraint {
  userId: string;
  type: string;
  startsAt: Date;
  endsAt: Date;
  reason?: string | null;
}

export interface ValidationInput {
  /** Monday (UTC midnight) of the week under validation. */
  weekStart: Date;
  /** The store whose schedule is being validated. */
  storeId: string;
  /** This store's shifts for the week — assigned and gap (`userId` null). */
  shifts: ValidatorShift[];
  /** Same users' shifts at OTHER stores in the same week (§6.5). */
  crossStoreShifts: ValidatorShift[];
  users: ValidatorUser[];
  constraints: ValidatorConstraint[];
}

export type ConflictsByShift = Map<string, ShiftConflict[]>;

/** Higher = more severe; the mapper surfaces the worst conflict per shift. */
const CONFLICT_SEVERITY: Record<ConflictType, number> = {
  overlap: 4,
  rank2_alone: 3,
  unavailable: 2,
  overtime: 1,
};

export function sortConflictsBySeverity(conflicts: ShiftConflict[]): ShiftConflict[] {
  return [...conflicts].sort(
    (a, b) => CONFLICT_SEVERITY[b.type] - CONFLICT_SEVERITY[a.type],
  );
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

/**
 * Runs every check and returns conflicts keyed by shift id. Only shifts of
 * the validated store are flagged (cross-store rows are evidence, not
 * subjects). Pure and deterministic.
 */
export function validateWeek(input: ValidationInput): ConflictsByShift {
  const conflicts: ConflictsByShift = new Map();
  const usersById = new Map(input.users.map((u) => [u.id, u]));

  const add = (shiftId: string, type: ConflictType, message: string, i18n: ConflictI18n) => {
    const list = conflicts.get(shiftId) ?? [];
    list.push({ type, message, i18n });
    conflicts.set(shiftId, list);
  };

  const assigned = input.shifts.filter(
    (s): s is ValidatorShift & { userId: string } => s.userId !== null,
  );

  // --- overlap (§6.5): any two shifts of the same user sharing time, across
  // all stores. Both local shifts of an overlapping pair are flagged; when
  // the counterpart is in another store only the local shift can be.
  const shiftsByUser = new Map<string, ValidatorShift[]>();
  for (const shift of [...assigned, ...input.crossStoreShifts]) {
    if (!shift.userId) continue;
    const list = shiftsByUser.get(shift.userId) ?? [];
    list.push(shift);
    shiftsByUser.set(shift.userId, list);
  }
  for (const userShifts of shiftsByUser.values()) {
    const sorted = [...userShifts].sort(
      (a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id),
    );
    for (let i = 0; i < sorted.length; i++) {
      for (let j = i + 1; j < sorted.length; j++) {
        const a = sorted[i];
        const b = sorted[j];
        if (b.startsAt.getTime() >= a.endsAt.getTime()) break; // sorted: no later b overlaps a
        if (!overlaps(a.startsAt, a.endsAt, b.startsAt, b.endsAt)) continue;
        for (const [local, other] of [
          [a, b],
          [b, a],
        ] as const) {
          if (local.storeId !== input.storeId) continue;
          const elsewhere = other.storeId !== input.storeId;
          const where = elsewhere ? " at another store" : "";
          add(
            local.id,
            "overlap",
            `Overlaps a shift${where} (${formatShiftRange(other.startsAt, other.endsAt)})`,
            { key: "overlap", otherStart: other.startsAt, otherEnd: other.endsAt, elsewhere },
          );
        }
      }
    }
  }

  // --- unavailable: shift intersects one of the user's availability
  // constraints (vacation, sick leave, appointment…).
  const constraintsByUser = new Map<string, ValidatorConstraint[]>();
  for (const c of input.constraints) {
    const list = constraintsByUser.get(c.userId) ?? [];
    list.push(c);
    constraintsByUser.set(c.userId, list);
  }
  for (const shift of assigned) {
    for (const c of constraintsByUser.get(shift.userId) ?? []) {
      if (!overlaps(shift.startsAt, shift.endsAt, c.startsAt, c.endsAt)) continue;
      const label = c.type.toLowerCase().replace(/_/g, " ");
      add(shift.id, "unavailable", `Employee is unavailable: ${label}`, {
        key: "unavailable",
        constraintType: c.type,
      });
    }
  }

  // --- rank2_alone (§6.1): per 30-min block of this store's week, every
  // block containing a RANK_2 must also contain a RANK_1. Gap shifts are
  // demand placeholders, not people, and cross-store staff don't anchor
  // this store — both are excluded from occupancy.
  const occupancy: (ValidatorShift & { userId: string })[][][] = Array.from(
    { length: DAYS_PER_WEEK },
    () => Array.from({ length: BLOCKS_PER_DAY }, () => []),
  );
  for (const shift of assigned) {
    const day = dayIndexOf(input.weekStart, shift.startsAt);
    if (day < 0 || day >= DAYS_PER_WEEK) continue;
    const startBlock = Math.floor(minutesIntoDay(shift.startsAt) / BLOCK_MINUTES);
    // Shifts never cross midnight in this domain; clamp defensively if one does.
    const endMinutes = minutesIntoDay(shift.endsAt);
    const endBlock =
      endMinutes === 0 || dayIndexOf(input.weekStart, shift.endsAt) > day
        ? BLOCKS_PER_DAY
        : Math.ceil(endMinutes / BLOCK_MINUTES);
    for (let b = startBlock; b < endBlock; b++) occupancy[day][b].push(shift);
  }
  const rank2AloneShifts = new Map<string, { day: number; blocks: number[] }>();
  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    for (let block = 0; block < BLOCKS_PER_DAY; block++) {
      const present = occupancy[day][block];
      if (present.length === 0) continue;
      const hasRank1 = present.some((s) => usersById.get(s.userId)?.rank === "RANK_1");
      if (hasRank1) continue;
      for (const shift of present) {
        if (usersById.get(shift.userId)?.rank !== "RANK_2") continue;
        const entry = rank2AloneShifts.get(shift.id) ?? { day, blocks: [] };
        entry.blocks.push(block);
        rank2AloneShifts.set(shift.id, entry);
      }
    }
  }
  for (const [shiftId, { blocks }] of rank2AloneShifts) {
    const shift = assigned.find((s) => s.id === shiftId)!;
    const from = new Date(
      shift.startsAt.getTime() -
        (minutesIntoDay(shift.startsAt) - blocks[0] * BLOCK_MINUTES) * 60_000,
    );
    add(
      shiftId,
      "rank2_alone",
      `Rank 2 alone from ${formatTime12h(from)} — a Rank 1 must be present (§6.1)`,
      { key: "rank2Alone", from },
    );
  }

  // --- overtime: cumulative weekly hours (all stores) beyond the contract.
  // Flags every local shift from the moment the running total tips over, in
  // chronological order, so the culprit shifts are the late-week ones.
  for (const user of input.users) {
    const all = (shiftsByUser.get(user.id) ?? []).slice().sort(
      (a, b) => a.startsAt.getTime() - b.startsAt.getTime() || a.id.localeCompare(b.id),
    );
    let total = 0;
    for (const shift of all) {
      total += durationHours(shift.startsAt, shift.endsAt);
      if (total <= user.weeklyContractHours) continue;
      if (shift.storeId !== input.storeId) continue;
      add(
        shift.id,
        "overtime",
        `Over contract: ${formatHours(total)} of ${user.weeklyContractHours}h this week`,
        { key: "overtimeWeekly", workedHours: total, contract: user.weeklyContractHours },
      );
    }
    // Daily cap (engine hard rule; here as a backstop for manual/seeded data).
    const byDay = new Map<number, number>();
    for (const shift of all) {
      const day = dayIndexOf(input.weekStart, shift.startsAt);
      byDay.set(day, (byDay.get(day) ?? 0) + durationHours(shift.startsAt, shift.endsAt));
    }
    for (const shift of all) {
      if (shift.storeId !== input.storeId) continue;
      const day = dayIndexOf(input.weekStart, shift.startsAt);
      const dayTotal = byDay.get(day) ?? 0;
      if (dayTotal > user.maxDailyHours) {
        add(
          shift.id,
          "overtime",
          `Exceeds max daily hours: ${formatHours(dayTotal)} of ${user.maxDailyHours}h`,
          { key: "overtimeDaily", workedHours: dayTotal, max: user.maxDailyHours },
        );
      }
    }
  }

  // Deterministic order: most severe first within each shift.
  for (const [shiftId, list] of conflicts) {
    conflicts.set(shiftId, sortConflictsBySeverity(list));
  }
  return conflicts;
}

function formatHours(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;
}
