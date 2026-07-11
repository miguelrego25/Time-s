/**
 * Input/output contracts for the scheduling engine (PRD §6).
 *
 * The engine is pure and works entirely in integer coordinates —
 * `dayIndex` (0 = Monday) and `blockIndex` (0–47, one 30-minute block each).
 * Dates only exist at the boundary: the caller converts DB rows into blocks,
 * and converts the resulting blocks back into DateTimes.
 */

import type { ConflictType } from "@/lib/types";
import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";

export type Rank = "RANK_1" | "RANK_2";

/** Store configuration + its per-store scheduling parameters. */
export interface EngineStore {
  id: string;
  /** Operating window, "HH:mm" 24h store-local time. */
  openTime: string;
  closeTime: string;
  /** Required capacity (sum of rank weights) per open block, off-peak. */
  minStaffCapacity: number;
  /** Required capacity during high-traffic blocks (§6.3). */
  peakStaffCapacity: number;
  /** A block is a peak when traffic >= ratio × that day's open-hours mean. */
  peakTrafficRatio: number;
  /** Minimum length of a generated shift, in minutes. */
  minShiftMinutes: number;
}

export interface EngineEmployee {
  id: string;
  name: string;
  rank: Rank;
  weeklyContractHours: number;
  maxDailyHours: number;
}

/** A half-open block range `[startBlock, endBlock)` on one day. */
export interface BlockRange {
  dayIndex: number;
  startBlock: number;
  endBlock: number;
}

/** Time the employee cannot work: an availability constraint (§5). */
export interface UnavailableInterval extends BlockRange {
  userId: string;
  /** ConstraintType from the DB, e.g. "VACATION". */
  type: string;
}

/** Time the employee is already committed to at another store (§6.5). */
export interface CrossStoreInterval extends BlockRange {
  userId: string;
}

export interface EngineInput {
  storeId: string;
  /** Monday of the target week, "YYYY-MM-DD". */
  weekStartIso: string;
  store: EngineStore;
  employees: EngineEmployee[];
  unavailable: UnavailableInterval[];
  crossStoreBusy: CrossStoreInterval[];
  /** Active traffic pattern, or null → base staffing everywhere (§6.3). */
  traffic: TrafficPatternData | null;
}

/** A shift the engine proposes; `userId: null` is an unfilled demand gap. */
export interface ProposedShift extends BlockRange {
  userId: string;
}

/** Uncovered demand the manager must resolve manually (§6.4). */
export interface EngineGap extends BlockRange {
  /** Capacity still missing across the run (max of its blocks). */
  missingCapacity: number;
}

export interface EngineConflict {
  /** Index into `EngineResult.assignments`, as `a<i>`. */
  shiftKey: string;
  type: ConflictType;
  message: string;
}

export interface EngineStats {
  assignedShifts: number;
  assignedHours: number;
  gapCount: number;
  gapHours: number;
  /** Share of required capacity that ended up covered, 0–1. */
  coverageRatio: number;
  warnings: string[];
}

export interface EngineResult {
  assignments: ProposedShift[];
  gaps: EngineGap[];
  conflicts: EngineConflict[];
  trace: TraceEntry[];
  stats: EngineStats;
}

// --- tracing ---------------------------------------------------------------

/** Itemized contribution of every weight to a candidate's score. */
export type ScoreBreakdown = Record<string, number>;

export interface CandidateTrace {
  userId: string;
  rank: Rank;
  move: "extend" | "open";
  score: number;
  breakdown: ScoreBreakdown;
}

export type TraceEntry =
  | { kind: "warning"; message: string }
  | {
      kind: "decision";
      dayIndex: number;
      blockIndex: number;
      required: number;
      coverage: number;
      chosen: CandidateTrace;
      candidates: CandidateTrace[];
    }
  | {
      kind: "gap";
      dayIndex: number;
      blockIndex: number;
      missing: number;
      reason: string;
    }
  | { kind: "fill"; userId: string; dayIndex: number; blockIndex: number; weekHours: number }
  | { kind: "summary"; stats: EngineStats };
