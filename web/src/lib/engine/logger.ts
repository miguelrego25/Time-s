/**
 * Structured engine trace. Every assignment decision records the full
 * candidate list with each candidate's weight breakdown, so the manager's
 * schedule can be explained (and the weights debugged) after the fact.
 */

import { BLOCK_MINUTES } from "@/lib/dates";
import type { CandidateTrace, ScoreBreakdown, TraceEntry } from "@/lib/engine/types";

const DAY_NAMES = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

/** Candidates listed per decision; the rest are dropped from the trace. */
const MAX_LOGGED_CANDIDATES = 10;

export function topCandidates(candidates: CandidateTrace[]): CandidateTrace[] {
  return candidates.slice(0, MAX_LOGGED_CANDIDATES);
}

export function blockTime(blockIndex: number): string {
  const minutes = blockIndex * BLOCK_MINUTES;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function formatBreakdown(breakdown: ScoreBreakdown): string {
  return Object.entries(breakdown)
    .filter(([, value]) => value !== 0)
    .map(([key, value]) => `${key}=${value.toFixed(1)}`)
    .join(" ");
}

function formatCandidate(candidate: CandidateTrace): string {
  return `${candidate.userId}(${candidate.rank === "RANK_1" ? "R1" : "R2"}, ${candidate.move}) ${candidate.score.toFixed(1)}`;
}

/** Human-readable dump of the trace to the server console. */
export function printTrace(trace: TraceEntry[], header: string): void {
  const log = (line: string) => console.log(`[engine] ${line}`);
  log(`=== ${header} ===`);

  for (const entry of trace) {
    switch (entry.kind) {
      case "warning":
        log(`WARN  ${entry.message}`);
        break;
      case "decision": {
        const at = `${DAY_NAMES[entry.dayIndex]} ${blockTime(entry.blockIndex)}`;
        log(
          `${at}  need ${entry.required.toFixed(1)} / cov ${entry.coverage.toFixed(1)}  ` +
            `-> ${formatCandidate(entry.chosen)}  [${formatBreakdown(entry.chosen.breakdown)}]`,
        );
        const others = entry.candidates.filter((c) => c.userId !== entry.chosen.userId);
        if (others.length > 0) {
          log(`        rejected: ${others.map(formatCandidate).join(" | ")}`);
        }
        break;
      }
      case "gap":
        log(
          `${DAY_NAMES[entry.dayIndex]} ${blockTime(entry.blockIndex)}  GAP missing ` +
            `${entry.missing.toFixed(1)} — ${entry.reason}`,
        );
        break;
      case "fill":
        log(
          `fill-to-contract: ${entry.userId} += 30min on ${DAY_NAMES[entry.dayIndex]} ` +
            `${blockTime(entry.blockIndex)} (week now ${entry.weekHours.toFixed(1)}h)`,
        );
        break;
      case "summary": {
        const s = entry.stats;
        log(
          `summary: ${s.assignedShifts} shifts (${s.assignedHours.toFixed(1)}h), ` +
            `${s.gapCount} gaps (${s.gapHours.toFixed(1)}h), ` +
            `${(s.coverageRatio * 100).toFixed(0)}% coverage`,
        );
        break;
      }
    }
  }
}
