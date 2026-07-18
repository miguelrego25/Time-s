/**
 * Pure gap-eligibility rules for manual resolution (§6.4) and cross-store
 * borrowing (§6.5, Phase 4.2). Composed from the same domain facts the shared
 * validator uses, but kept OUT of the engine (lib/engine is off-limits): this
 * module reuses the engine's *concepts*, not its code (HANDOVER §5.1).
 *
 * A candidate — local OR borrowed from another store — may fill a gap only if
 * none of the HARD rules forbids it:
 *   - no time overlap with the candidate's own shifts, at ANY store (§6.5).
 *     For a borrowed employee this is exactly the "overlap with their home
 *     schedule" rule that Phase 4.2 must inhibit.
 *   - the gap doesn't intersect one of the candidate's availability constraints
 *   - a RANK_2 candidate has a RANK_1 present in EVERY block of the gap, in the
 *     store being staffed (§6.1) — borrowed staff don't get to be alone either.
 *
 * The "max 2 shifts/day" rule (§6.2) is deliberately NOT a hard block here:
 * per §6.4 the manager may override, and any resulting 3rd shift is flagged on
 * the canvas afterwards (see lib/shift-limits.ts) rather than being prevented.
 *
 * "UTC as wall time" convention applies (see lib/dates.ts).
 */

import {
  BLOCKS_PER_DAY,
  DAYS_PER_WEEK,
  dayIndexOf,
  endBlockOf,
  formatShiftRange,
  startBlockOf,
} from "@/lib/dates";
import type { ValidatorRank } from "@/lib/engine/validation";
import type { AccentColor, GapCandidate } from "@/lib/types";

export interface EligibilityUser {
  id: string;
  name: string;
  initials: string;
  rank: ValidatorRank;
  accent: AccentColor;
  /** Home store name — set for borrowed (external) candidates only. */
  storeName?: string;
}

export interface EligibilityShift {
  userId: string | null;
  startsAt: Date;
  endsAt: Date;
}

export interface EligibilityConstraint {
  userId: string;
  type: string;
  startsAt: Date;
  endsAt: Date;
}

export interface EligibilityGap {
  startsAt: Date;
  endsAt: Date;
}

export interface EligibilityInput {
  weekStart: Date;
  /** This store's roster (home staff + already-imported): the local pool. */
  localUsers: EligibilityUser[];
  /** Employees of OTHER stores, offered for borrowing (§6.5). */
  externalUsers: EligibilityUser[];
  /** This store's assigned shifts (gap rows, userId null, are ignored). */
  storeShifts: EligibilityShift[];
  /** Local users' shifts at other stores this week, for overlap checks (§6.5). */
  crossStoreShifts: EligibilityShift[];
  /** External users' shifts anywhere this week, for their overlap checks (§6.5). */
  externalShifts: EligibilityShift[];
  /** Availability constraints for every candidate (local + external). */
  constraints: EligibilityConstraint[];
}

/** Both candidate pools for a single gap; the popover renders them as tabs. */
export interface GapCandidateSet {
  local: GapCandidate[];
  crossStore: GapCandidate[];
}

function overlaps(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart.getTime() < bEnd.getTime() && bStart.getTime() < aEnd.getTime();
}

function humanizeConstraint(type: string): string {
  return type.toLowerCase().replace(/_/g, " ");
}

/** Eligible first, otherwise stable (each pool is pre-sorted by the caller). */
function eligibleFirst(candidates: GapCandidate[]): GapCandidate[] {
  return candidates.sort((a, b) => Number(b.eligible) - Number(a.eligible));
}

/**
 * Precomputes shared indexes once, then returns a fast per-gap evaluator that
 * yields both candidate pools. Every candidate is listed — eligible ones first,
 * then ineligible ones with a reason — so the popover can show why an option
 * is off (and, for borrowed staff, that they clash with their home schedule).
 */
export function buildGapEvaluator(
  input: EligibilityInput,
): (gap: EligibilityGap) => GapCandidateSet {
  const usersById = new Map(
    [...input.localUsers, ...input.externalUsers].map((u) => [u.id, u]),
  );

  // Every assigned shift a user has (this store + cross-store + external), for
  // overlap checks. Keyed by user, so one map serves local and borrowed alike.
  const shiftsByUser = new Map<string, EligibilityShift[]>();
  for (const shift of [
    ...input.storeShifts,
    ...input.crossStoreShifts,
    ...input.externalShifts,
  ]) {
    if (!shift.userId) continue;
    const list = shiftsByUser.get(shift.userId) ?? [];
    list.push(shift);
    shiftsByUser.set(shift.userId, list);
  }

  const constraintsByUser = new Map<string, EligibilityConstraint[]>();
  for (const c of input.constraints) {
    const list = constraintsByUser.get(c.userId) ?? [];
    list.push(c);
    constraintsByUser.set(c.userId, list);
  }

  // RANK_1 presence per (day, block) from THIS store's assigned shifts — the
  // anchor a RANK_2 needs (§6.1). Cross-store staff don't anchor this store.
  const rank1Present: boolean[][] = Array.from({ length: DAYS_PER_WEEK }, () =>
    new Array<boolean>(BLOCKS_PER_DAY).fill(false),
  );
  for (const shift of input.storeShifts) {
    if (!shift.userId || usersById.get(shift.userId)?.rank !== "RANK_1") continue;
    const day = dayIndexOf(input.weekStart, shift.startsAt);
    if (day < 0 || day >= DAYS_PER_WEEK) continue;
    const from = startBlockOf(shift.startsAt);
    const to = endBlockOf(input.weekStart, shift.endsAt, day);
    for (let b = from; b < to; b++) rank1Present[day][b] = true;
  }

  return (gap) => {
    const day = dayIndexOf(input.weekStart, gap.startsAt);
    const gapStartBlock = startBlockOf(gap.startsAt);
    const gapEndBlock = endBlockOf(input.weekStart, gap.endsAt, day);

    const evaluate = (user: EligibilityUser): GapCandidate => {
      const base = {
        id: user.id,
        name: user.name,
        initials: user.initials,
        accent: user.accent,
        storeName: user.storeName,
      };

      // 1) Overlap with any of the candidate's own shifts, any store (§6.5).
      const clash = (shiftsByUser.get(user.id) ?? []).find((s) =>
        overlaps(gap.startsAt, gap.endsAt, s.startsAt, s.endsAt),
      );
      if (clash) {
        const where = user.storeName ? ` at ${user.storeName}` : "";
        return {
          ...base,
          eligible: false,
          reason: `Already working${where} ${formatShiftRange(clash.startsAt, clash.endsAt)}`,
        };
      }

      // 2) Availability constraint (vacation, sick leave, appointment…).
      const constraint = (constraintsByUser.get(user.id) ?? []).find((c) =>
        overlaps(gap.startsAt, gap.endsAt, c.startsAt, c.endsAt),
      );
      if (constraint) {
        return {
          ...base,
          eligible: false,
          reason: `Unavailable (${humanizeConstraint(constraint.type)})`,
        };
      }

      // 3) Rank 2 may never be alone (§6.1): a RANK_1 must already cover every
      // block of the gap in this store. RANK_1 candidates are their own anchor.
      if (user.rank === "RANK_2" && day >= 0 && day < DAYS_PER_WEEK) {
        let covered = true;
        for (let b = gapStartBlock; b < gapEndBlock; b++) {
          if (!rank1Present[day][b]) {
            covered = false;
            break;
          }
        }
        if (!covered) {
          return {
            ...base,
            eligible: false,
            reason: "No Rank 1 present for the whole slot (§6.1)",
          };
        }
      }

      return { ...base, eligible: true };
    };

    return {
      local: eligibleFirst(input.localUsers.map(evaluate)),
      crossStore: eligibleFirst(input.externalUsers.map(evaluate)),
    };
  };
}
