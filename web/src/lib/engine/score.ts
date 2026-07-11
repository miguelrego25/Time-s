/**
 * Candidate scoring. Every factor is recorded separately so the trace can
 * explain *why* an employee was picked — the weights are the only thing that
 * needs tuning, and they must be debuggable.
 *
 * Hard constraints are never expressed here: an illegal move is not scored
 * low, it is never generated (see assign.ts).
 */

import { RANK_WEIGHTS, type EngineWeights } from "@/lib/engine/config";
import type { EngineEmployee, ScoreBreakdown } from "@/lib/engine/types";

export interface CandidateContext {
  employee: EngineEmployee;
  kind: "extend" | "open";
  /** Blocks this move adds to the employee's week. */
  blocksAdded: number;
  /** The employee's assigned minutes before the move. */
  weekMinutes: number;
  /** How many separate shifts the employee already has that day. */
  intervalsToday: number;
  /** Whether a RANK_1 already covers the target block. */
  hasAnchor: boolean;
  /** Capacity the target block still needs. */
  remainingNeed: number;
}

export function scoreCandidate(
  ctx: CandidateContext,
  weights: EngineWeights,
): { score: number; breakdown: ScoreBreakdown } {
  const { employee } = ctx;
  const contractMinutes = employee.weeklyContractHours * 60;
  const addedMinutes = ctx.blocksAdded * 30;
  const rankWeight = RANK_WEIGHTS[employee.rank];

  // Furthest below contract goes first (fairness + honoring contracts).
  const deficitRatio = Math.min(
    1,
    Math.max(0, (contractMinutes - ctx.weekMinutes) / contractMinutes),
  );
  const contractDeficit = deficitRatio * weights.CONTRACT_DEFICIT;

  // Continuous shifts beat split shifts (§6.2).
  const continuity = ctx.kind === "extend" ? weights.CONTINUITY : 0;
  const splitPenalty =
    ctx.kind === "open" && ctx.intervalsToday >= 1 ? -weights.SPLIT_PENALTY : 0;

  // Only a RANK_1 can open coverage in an unanchored block (§6.1), so make
  // that structurally-forced choice also the obvious one to the scorer.
  const rank1Anchor =
    !ctx.hasAnchor && employee.rank === "RANK_1" ? weights.RANK1_ANCHOR : 0;

  // Don't buy 1.0 of capacity when 0.5 closes the gap.
  const overshoot = Math.max(0, rankWeight - ctx.remainingNeed);
  const capacityOvershoot = -overshoot * weights.CAPACITY_OVERSHOOT;

  // Overtime is discouraged, not forbidden — the manager sees it as a flag.
  const excessMinutes = Math.max(0, ctx.weekMinutes + addedMinutes - contractMinutes);
  const overtime = -(excessMinutes / 60) * weights.OVERTIME_PENALTY;

  const breakdown: ScoreBreakdown = {
    contractDeficit,
    continuity,
    splitPenalty,
    rank1Anchor,
    capacityOvershoot,
    overtime,
  };
  const score = Object.values(breakdown).reduce((sum, value) => sum + value, 0);
  return { score, breakdown };
}
