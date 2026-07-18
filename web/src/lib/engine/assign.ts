/**
 * The solver: a deterministic greedy construction followed by repair passes.
 *
 * Not an ILP — coverage is built chronologically, block by block, always
 * taking the highest-scoring *legal* move. Hard constraints are enforced by
 * never generating an illegal move:
 *
 *  - §6.1 Rank 2 never alone: in a block with no RANK_1 present, RANK_2
 *    candidates are discarded outright, and a RANK_2 may only open a shift
 *    whose *every* block is already anchored by a RANK_1. Coverage never
 *    shrinks during a run, so an anchor can never disappear underneath them.
 *  - §6.2 Max 2 visits/day: opening a shift requires < 2 existing intervals.
 *  - Availability, cross-store commitments and maxDailyHours gate every move.
 *
 * §6.4 Resilient failure: when no legal move exists the block is left short
 * and the scan continues — the engine never throws and never blocks.
 */

import { DAYS_PER_WEEK } from "@/lib/dates";
import {
  EPSILON,
  MAX_FILL_ITERATIONS,
  MAX_MOVES_PER_BLOCK,
  MAX_VISITS_PER_DAY,
  RANK_WEIGHTS,
  type EngineWeights,
} from "@/lib/engine/config";
import type { AvailabilityIndex } from "@/lib/engine/availability";
import type { DemandGrid } from "@/lib/engine/demand";
import { topCandidates } from "@/lib/engine/logger";
import { hoursBankAdjustment, scoreCandidate } from "@/lib/engine/score";
import { emptyGrid, minutesToBlocks, openBlocks, type OpenWindow } from "@/lib/engine/slots";
import type {
  CandidateTrace,
  EngineEmployee,
  EngineInput,
  ProposedShift,
  TraceEntry,
} from "@/lib/engine/types";

/** A contiguous block of work: `[startBlock, endBlock)`. */
interface Interval {
  startBlock: number;
  endBlock: number;
}

interface EmployeeState {
  employee: EngineEmployee;
  /** intervals[day] — kept sorted by startBlock, never overlapping. */
  intervals: Interval[][];
  dayMinutes: number[];
  weekMinutes: number;
}

type Move =
  | { kind: "extend"; state: EmployeeState; dayIndex: number; intervalIndex: number; forward: boolean }
  | { kind: "open"; state: EmployeeState; dayIndex: number; startBlock: number; endBlock: number };

export interface SolveContext {
  input: EngineInput;
  demand: DemandGrid;
  availability: AvailabilityIndex;
  window: OpenWindow;
  weights: EngineWeights;
}

export interface SolveResult {
  assignments: ProposedShift[];
  /** Effective weighted capacity per block, after all passes. */
  coverage: number[][];
  trace: TraceEntry[];
}

export function solve(ctx: SolveContext): SolveResult {
  const trace: TraceEntry[] = [];
  for (const warning of ctx.demand.warnings) trace.push({ kind: "warning", message: warning });

  const states = new Map<string, EmployeeState>();
  // Stable base order; every tie-break ends on employee id.
  const roster = [...ctx.input.employees].sort((a, b) => a.id.localeCompare(b.id));
  for (const employee of roster) {
    states.set(employee.id, {
      employee,
      intervals: Array.from({ length: DAYS_PER_WEEK }, () => []),
      dayMinutes: new Array(DAYS_PER_WEEK).fill(0),
      weekMinutes: 0,
    });
  }

  const rank1Count = emptyGrid(0);
  const rank2Count = emptyGrid(0);

  /**
   * Effective capacity (§6.1): a RANK_2 with no RANK_1 present contributes
   * nothing. The solver never creates that state, so this is also the
   * invariant it maintains.
   */
  const coverageAt = (day: number, block: number): number =>
    rank1Count[day][block] === 0
      ? 0
      : rank1Count[day][block] * RANK_WEIGHTS.RANK_1 + rank2Count[day][block] * RANK_WEIGHTS.RANK_2;

  const freeAt = (userId: string, day: number, block: number): boolean =>
    ctx.availability.free.get(userId)?.[day][block] ?? false;

  const coversAt = (state: EmployeeState, day: number, block: number): boolean =>
    state.intervals[day].some((i) => block >= i.startBlock && block < i.endBlock);

  const occupy = (state: EmployeeState, day: number, block: number) => {
    if (state.employee.rank === "RANK_1") rank1Count[day][block]++;
    else rank2Count[day][block]++;
    state.dayMinutes[day] += 30;
    state.weekMinutes += 30;
  };

  const withinDailyCap = (state: EmployeeState, day: number, addedBlocks: number): boolean =>
    state.dayMinutes[day] + addedBlocks * 30 <= state.employee.maxDailyHours * 60;

  /** A RANK_2 may only work blocks a RANK_1 already covers (§6.1). */
  const anchored = (employee: EngineEmployee, day: number, block: number): boolean =>
    employee.rank === "RANK_1" || rank1Count[day][block] > 0;

  const blocks = openBlocks(ctx.window);
  const minShiftBlocks = Math.min(
    minutesToBlocks(ctx.input.store.minShiftMinutes),
    Math.max(1, ctx.window.endBlock - ctx.window.startBlock),
  );

  // Seed pre-existing manual assignments ("preserve manual edits" mode,
  // empty by default) before Pass A runs. Occupying their capacity/anchor/
  // day-visit/contract bookkeeping up front means Pass A only ever fills
  // what's genuinely still missing — it never re-scores or duplicates a
  // block a manager already placed by hand. An employee outside this
  // store's roster (borrowed from elsewhere, §6.5) has no `state` to grow,
  // so only its coverage/anchor contribution is recorded.
  for (const existing of ctx.input.existingAssignments ?? []) {
    const state = states.get(existing.userId);
    if (state) {
      state.intervals[existing.dayIndex].push({
        startBlock: existing.startBlock,
        endBlock: existing.endBlock,
      });
      for (let b = existing.startBlock; b < existing.endBlock; b++) {
        occupy(state, existing.dayIndex, b);
      }
    } else {
      for (let b = existing.startBlock; b < existing.endBlock; b++) {
        if (existing.rank === "RANK_1") rank1Count[existing.dayIndex][b]++;
        else rank2Count[existing.dayIndex][b]++;
      }
    }
  }
  for (const state of states.values()) {
    for (let day = 0; day < DAYS_PER_WEEK; day++) {
      state.intervals[day].sort((a, b) => a.startBlock - b.startBlock);
    }
  }

  /** An adjacent interval this employee can grow by one block to cover `block`. */
  function findExtension(state: EmployeeState, day: number, block: number): Move | null {
    const intervals = state.intervals[day];
    for (let index = 0; index < intervals.length; index++) {
      const interval = intervals[index];
      const forward = interval.endBlock === block;
      const backward = interval.startBlock === block + 1;
      if (!forward && !backward) continue;
      return { kind: "extend", state, dayIndex: day, intervalIndex: index, forward };
    }
    return null;
  }

  /**
   * The latest-starting legal shift window covering `block`. Starting later
   * is preferred (it covers the block we actually need now); earlier starts
   * are only considered when the day would otherwise run past closing time.
   */
  function findOpenWindow(state: EmployeeState, day: number, block: number): Move | null {
    if (state.intervals[day].length >= MAX_VISITS_PER_DAY) return null;
    if (!withinDailyCap(state, day, minShiftBlocks)) return null;

    const highest = Math.min(block, ctx.window.endBlock - minShiftBlocks);
    const lowest = Math.max(ctx.window.startBlock, block - minShiftBlocks + 1);
    for (let start = highest; start >= lowest; start--) {
      const end = start + minShiftBlocks;
      let legal = true;
      for (let b = start; b < end && legal; b++) {
        legal =
          freeAt(state.employee.id, day, b) &&
          !coversAt(state, day, b) &&
          anchored(state.employee, day, b);
      }
      if (legal) return { kind: "open", state, dayIndex: day, startBlock: start, endBlock: end };
    }
    return null;
  }

  function applyMove(move: Move): void {
    if (move.kind === "extend") {
      const interval = move.state.intervals[move.dayIndex][move.intervalIndex];
      const block = move.forward ? interval.endBlock : interval.startBlock - 1;
      if (move.forward) interval.endBlock++;
      else interval.startBlock--;
      occupy(move.state, move.dayIndex, block);
      return;
    }
    move.state.intervals[move.dayIndex].push({
      startBlock: move.startBlock,
      endBlock: move.endBlock,
    });
    move.state.intervals[move.dayIndex].sort((a, b) => a.startBlock - b.startBlock);
    for (let b = move.startBlock; b < move.endBlock; b++) occupy(move.state, move.dayIndex, b);
  }

  // --- Pass A: build coverage, chronologically -----------------------------
  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    for (const block of blocks) {
      const required = ctx.demand.required[day][block];
      let iterations = 0;

      while (coverageAt(day, block) + EPSILON < required && iterations++ < MAX_MOVES_PER_BLOCK) {
        const hasAnchor = rank1Count[day][block] > 0;
        const remainingNeed = required - coverageAt(day, block);

        const scored: { move: Move; trace: CandidateTrace; deficit: number }[] = [];
        for (const employee of roster) {
          // §6.1 structural gate: without an anchor, only a RANK_1 is eligible.
          if (!hasAnchor && employee.rank === "RANK_2") continue;

          const state = states.get(employee.id)!;
          if (coversAt(state, day, block)) continue;
          if (!freeAt(employee.id, day, block)) continue;

          let move = findExtension(state, day, block);
          if (move && !withinDailyCap(state, day, 1)) move = null;
          if (!move) move = findOpenWindow(state, day, block);
          if (!move) continue;

          const blocksAdded =
            move.kind === "extend" ? 1 : move.endBlock - move.startBlock;
          const { score, breakdown } = scoreCandidate(
            {
              employee,
              kind: move.kind,
              blocksAdded,
              weekMinutes: state.weekMinutes,
              intervalsToday: state.intervals[day].length,
              hasAnchor,
              remainingNeed,
            },
            ctx.weights,
          );
          scored.push({
            move,
            trace: { userId: employee.id, rank: employee.rank, move: move.kind, score, breakdown },
            deficit: employee.weeklyContractHours * 60 - state.weekMinutes,
          });
        }

        if (scored.length === 0) {
          trace.push({
            kind: "gap",
            dayIndex: day,
            blockIndex: block,
            missing: remainingNeed,
            reason: hasAnchor
              ? "no eligible employee (unavailable, daily cap, or 2 visits already)"
              : "no Rank 1 available to anchor the block",
          });
          break;
        }

        // Deterministic ordering: score, then contract deficit, then seniority, then id.
        scored.sort(
          (a, b) =>
            b.trace.score - a.trace.score ||
            b.deficit - a.deficit ||
            rankOrder(a.trace.rank) - rankOrder(b.trace.rank) ||
            a.trace.userId.localeCompare(b.trace.userId),
        );
        const best = scored[0];
        applyMove(best.move);
        trace.push({
          kind: "decision",
          dayIndex: day,
          blockIndex: block,
          required,
          coverage: coverageAt(day, block),
          chosen: best.trace,
          candidates: topCandidates(scored.map((s) => s.trace)),
        });
      }
    }
  }

  // --- Pass B: fill to contract -------------------------------------------
  // Grows existing shifts toward each employee's contracted hours, busiest
  // block first. Two deliberate limits: it never opens a new visit (an extra
  // trip to the store would violate the spirit of §6.2), and it only extends
  // into blocks the store actually needs staffed — filling a contract must
  // never conjure coverage in hours with no demand.
  const demandAt = (day: number, block: number): number =>
    ctx.demand.traffic?.[day][block] ?? ctx.demand.required[day][block];

  const isNeeded = (day: number, block: number): boolean =>
    ctx.demand.required[day][block] > EPSILON;

  let iterations = 0;
  let progressed = true;
  while (progressed && iterations++ < MAX_FILL_ITERATIONS) {
    progressed = false;
    // Contract deficit dominates (furthest-below-contract first); the hours-bank
    // signal only nudges close calls, same soft weight as the Pass A scorer.
    const fillPriority = (s: EmployeeState): number =>
      s.employee.weeklyContractHours * 60 - s.weekMinutes + hoursBankAdjustment(s.employee, ctx.weights);

    const hungry = [...states.values()]
      .filter((s) => s.weekMinutes + 30 <= s.employee.weeklyContractHours * 60)
      .sort((a, b) => fillPriority(b) - fillPriority(a) || a.employee.id.localeCompare(b.employee.id));

    for (const state of hungry) {
      const best = bestFillExtension(state);
      if (!best) continue;
      applyMove(best);
      progressed = true;
      trace.push({
        kind: "fill",
        userId: state.employee.id,
        dayIndex: best.dayIndex,
        blockIndex: lastOccupiedBlock(best),
        weekHours: state.weekMinutes / 60,
      });
    }
  }

  function lastOccupiedBlock(move: Move & { kind: "extend" }): number {
    const interval = move.state.intervals[move.dayIndex][move.intervalIndex];
    return move.forward ? interval.endBlock - 1 : interval.startBlock;
  }

  function bestFillExtension(state: EmployeeState): (Move & { kind: "extend" }) | null {
    let best: { move: Move & { kind: "extend" }; demand: number; day: number; block: number } | null =
      null;
    for (let day = 0; day < DAYS_PER_WEEK; day++) {
      if (!withinDailyCap(state, day, 1)) continue;
      const intervals = state.intervals[day];
      for (let index = 0; index < intervals.length; index++) {
        for (const forward of [true, false]) {
          const interval = intervals[index];
          const block = forward ? interval.endBlock : interval.startBlock - 1;
          if (block < ctx.window.startBlock || block >= ctx.window.endBlock) continue;
          if (!isNeeded(day, block)) continue;
          if (!freeAt(state.employee.id, day, block)) continue;
          if (coversAt(state, day, block)) continue;
          if (!anchored(state.employee, day, block)) continue;

          const demand = demandAt(day, block);
          const better =
            !best ||
            demand > best.demand ||
            (demand === best.demand && (day < best.day || (day === best.day && block < best.block)));
          if (better) {
            best = {
              move: { kind: "extend", state, dayIndex: day, intervalIndex: index, forward },
              demand,
              day,
              block,
            };
          }
        }
      }
    }
    return best?.move ?? null;
  }

  // --- Pass C: merge touching intervals (continuity, §6.2) -----------------
  for (const state of states.values()) {
    for (let day = 0; day < DAYS_PER_WEEK; day++) {
      const merged: Interval[] = [];
      for (const interval of state.intervals[day].sort((a, b) => a.startBlock - b.startBlock)) {
        const previous = merged[merged.length - 1];
        if (previous && previous.endBlock === interval.startBlock) {
          previous.endBlock = interval.endBlock;
        } else {
          merged.push({ ...interval });
        }
      }
      state.intervals[day] = merged;
    }
  }

  const assignments: ProposedShift[] = [];
  for (const state of states.values()) {
    for (let day = 0; day < DAYS_PER_WEEK; day++) {
      for (const interval of state.intervals[day]) {
        assignments.push({
          userId: state.employee.id,
          dayIndex: day,
          startBlock: interval.startBlock,
          endBlock: interval.endBlock,
        });
      }
    }
  }
  assignments.sort(
    (a, b) =>
      a.dayIndex - b.dayIndex ||
      a.startBlock - b.startBlock ||
      a.userId.localeCompare(b.userId),
  );

  const coverage = emptyGrid(0);
  for (let day = 0; day < DAYS_PER_WEEK; day++) {
    for (let block = 0; block < coverage[day].length; block++) {
      coverage[day][block] = coverageAt(day, block);
    }
  }

  return { assignments, coverage, trace };
}

function rankOrder(rank: EngineEmployee["rank"]): number {
  return rank === "RANK_1" ? 0 : 1;
}
