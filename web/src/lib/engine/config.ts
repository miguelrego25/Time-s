/**
 * Engine tuning knobs.
 *
 * Business parameters (staffing minimums, peak threshold, minimum shift
 * length) deliberately live on the `Store` row — they are per-store and the
 * manager must be able to adjust them. What lives here is only the *scoring*
 * policy: how the solver picks between otherwise-legal candidates.
 *
 * Every function takes the weights as a parameter, so tests can override them.
 */

import type { Rank } from "@/lib/engine/types";

/** PRD §6.1 — capacity contributed by each rank. */
export const RANK_WEIGHTS: Record<Rank, number> = {
  RANK_1: 1.0,
  RANK_2: 0.5,
};

/** PRD §6.2 — hard limit on store visits per employee per day. */
export const MAX_VISITS_PER_DAY = 2;

/** Float comparisons on capacity sums (multiples of 0.5). */
export const EPSILON = 1e-9;

export interface EngineWeights {
  /** A RANK_1 filling an unanchored block: nothing else can legally cover it. */
  RANK1_ANCHOR: number;
  /** Prefer whoever is furthest below their contracted hours. */
  CONTRACT_DEFICIT: number;
  /** Prefer growing an existing shift over starting a new one (§6.2). */
  CONTINUITY: number;
  /** Penalize a second visit on the same day (split shift, §6.2). */
  SPLIT_PENALTY: number;
  /** Penalize pushing an employee past their weekly contract. */
  OVERTIME_PENALTY: number;
  /** Penalize capacity bought in excess of what the block still needs. */
  CAPACITY_OVERSHOOT: number;
  /**
   * Soft nudge toward whoever carries the least surplus in the hours bank —
   * spreads extra/overtime hours away from people who already have a lot
   * banked, instead of letting the same few keep accumulating (user request
   * 2026-07-14). Deliberately smaller than CAPACITY_OVERSHOOT: it only
   * tips close calls, never overrides rank/continuity/contract priorities.
   */
  HOURS_BANK_BALANCE: number;
}

export const DEFAULT_WEIGHTS: EngineWeights = {
  RANK1_ANCHOR: 100,
  CONTRACT_DEFICIT: 50,
  CONTINUITY: 30,
  SPLIT_PENALTY: 40,
  OVERTIME_PENALTY: 60,
  CAPACITY_OVERSHOOT: 20,
  HOURS_BANK_BALANCE: 15,
};

/** Safety valve: a block can never need more than this many assignments. */
export const MAX_MOVES_PER_BLOCK = 12;

/** Safety valve for the fill-to-contract repair loop. */
export const MAX_FILL_ITERATIONS = 5000;
