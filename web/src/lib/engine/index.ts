/**
 * Entry point of the scheduling engine (PRD §6).
 *
 * `generateWeekSchedule` is pure and deterministic: same input, same output.
 * It validates its input with Zod, builds the demand curve and availability
 * masks, runs the solver, recomputes the remaining gaps, and finally runs the
 * *same* validator the read path uses — so anything the UI would flag is
 * reported here too.
 */

import { DAYS_PER_WEEK, dateAtBlock, isoDateToUTC } from "@/lib/dates";
import { buildAvailability } from "@/lib/engine/availability";
import { DEFAULT_WEIGHTS, EPSILON, type EngineWeights } from "@/lib/engine/config";
import { buildDemand, totalRequired } from "@/lib/engine/demand";
import { engineInputSchema } from "@/lib/engine/input-schema";
import { blocksToHours, openWindowOf } from "@/lib/engine/slots";
import { solve } from "@/lib/engine/assign";
import { validateWeek, type ValidatorShift } from "@/lib/engine/validation";
import type {
  EngineConflict,
  EngineGap,
  EngineInput,
  EngineResult,
  EngineStats,
  TraceEntry,
} from "@/lib/engine/types";

export { DEFAULT_WEIGHTS } from "@/lib/engine/config";
export { printTrace } from "@/lib/engine/logger";
export { roleLabelForBlock } from "@/lib/engine/slots";
export { toBlockRanges } from "@/lib/engine/availability";
export type { EngineInput, EngineResult } from "@/lib/engine/types";

/** Store id used for the engine's synthetic cross-store validator rows. */
const CROSS_STORE_ID = "__cross_store__";

export function generateWeekSchedule(
  rawInput: EngineInput,
  weights: EngineWeights = DEFAULT_WEIGHTS,
): EngineResult {
  const input = engineInputSchema.parse(rawInput) as EngineInput;

  const window = openWindowOf(input.store);
  const demand = buildDemand(input.traffic, window, input.store);
  const availability = buildAvailability(
    input.employees,
    input.unavailable,
    input.crossStoreBusy,
    window,
  );

  const { assignments, coverage, trace } = solve({
    input,
    demand,
    availability,
    window,
    weights,
  });

  // Gaps are recomputed from the final coverage rather than recorded during
  // the scan: the fill-to-contract pass can close blocks that were short
  // when they were first visited.
  const gaps = collectGaps(demand.required, coverage);

  const weekStart = isoDateToUTC(input.weekStartIso);
  const conflicts = runValidator(input, assignments, weekStart);

  const assignedHours = assignments.reduce(
    (sum, a) => sum + blocksToHours(a.endBlock - a.startBlock),
    0,
  );
  const gapHours = gaps.reduce((sum, g) => sum + blocksToHours(g.endBlock - g.startBlock), 0);
  const required = totalRequired(demand);
  const covered = demand.required.reduce(
    (sum, day, dayIndex) =>
      sum + day.reduce((d, req, block) => d + Math.min(req, coverage[dayIndex][block]), 0),
    0,
  );

  const stats: EngineStats = {
    assignedShifts: assignments.length,
    assignedHours,
    gapCount: gaps.length,
    gapHours,
    coverageRatio: required > 0 ? covered / required : 1,
    warnings: demand.warnings,
  };
  const fullTrace: TraceEntry[] = [...trace, { kind: "summary", stats }];

  return { assignments, gaps, conflicts, trace: fullTrace, stats };
}

/** Contiguous runs of under-covered blocks with the same missing capacity. */
function collectGaps(required: number[][], coverage: number[][]): EngineGap[] {
  const gaps: EngineGap[] = [];
  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    let run: EngineGap | null = null;
    for (let block = 0; block < required[day].length; block++) {
      const missing = round2(required[day][block] - coverage[day][block]);
      const short = missing > EPSILON;
      if (short && run && run.endBlock === block && run.missingCapacity === missing) {
        run.endBlock = block + 1;
        continue;
      }
      if (run) gaps.push(run);
      run = short
        ? { dayIndex: day, startBlock: block, endBlock: block + 1, missingCapacity: missing }
        : null;
    }
    if (run) gaps.push(run);
  }
  return gaps;
}

/** Runs the shared validator over the engine's own output (defense in depth). */
function runValidator(
  input: EngineInput,
  assignments: EngineResult["assignments"],
  weekStart: Date,
): EngineConflict[] {
  const shifts: ValidatorShift[] = assignments.map((a, index) => ({
    id: `a${index}`,
    userId: a.userId,
    storeId: input.storeId,
    startsAt: dateAtBlock(weekStart, a.dayIndex, a.startBlock),
    endsAt: dateAtBlock(weekStart, a.dayIndex, a.endBlock),
  }));

  // A seeded existing assignment for someone outside this store's roster
  // (borrowed from another store, §6.5) never appears in `assignments` — the
  // solver only tracks/moves its own roster. Without re-adding it here as
  // local evidence, a Rank 2 the solver correctly anchored against it would
  // be misreported as alone by this same validator.
  const rosterIds = new Set(input.employees.map((e) => e.id));
  const borrowedSeeds = (input.existingAssignments ?? []).filter((e) => !rosterIds.has(e.userId));
  const borrowedEvidence: ValidatorShift[] = borrowedSeeds.map((b, index) => ({
    id: `e${index}`,
    userId: b.userId,
    storeId: input.storeId,
    startsAt: dateAtBlock(weekStart, b.dayIndex, b.startBlock),
    endsAt: dateAtBlock(weekStart, b.dayIndex, b.endBlock),
  }));

  const crossStoreShifts: ValidatorShift[] = input.crossStoreBusy.map((b, index) => ({
    id: `x${index}`,
    userId: b.userId,
    storeId: CROSS_STORE_ID,
    startsAt: dateAtBlock(weekStart, b.dayIndex, b.startBlock),
    endsAt: dateAtBlock(weekStart, b.dayIndex, b.endBlock),
  }));

  const conflicts = validateWeek({
    weekStart,
    storeId: input.storeId,
    shifts: [...shifts, ...borrowedEvidence],
    crossStoreShifts,
    users: [
      ...input.employees,
      // No real contract/daily-hours data travels with a borrowed seed (the
      // engine stays I/O-free) — Infinity keeps this evidence-only row from
      // ever tripping the overtime check itself.
      ...borrowedSeeds.map((b) => ({
        id: b.userId,
        name: b.userId,
        rank: b.rank,
        weeklyContractHours: Number.POSITIVE_INFINITY,
        maxDailyHours: Number.POSITIVE_INFINITY,
      })),
    ],
    constraints: input.unavailable.map((u) => ({
      userId: u.userId,
      type: u.type,
      startsAt: dateAtBlock(weekStart, u.dayIndex, u.startBlock),
      endsAt: dateAtBlock(weekStart, u.dayIndex, u.endBlock),
    })),
  });

  const flat: EngineConflict[] = [];
  for (const [shiftKey, list] of conflicts) {
    if (!shiftKey.startsWith("a")) continue; // evidence-only rows are never reported themselves
    for (const conflict of list) {
      flat.push({ shiftKey, type: conflict.type, message: conflict.message });
    }
  }
  return flat.sort((a, b) => a.shiftKey.localeCompare(b.shiftKey));
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
