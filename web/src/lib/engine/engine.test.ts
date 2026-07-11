import { describe, expect, it } from "vitest";

import { generateWeekSchedule } from "@/lib/engine";
import { DEFAULT_WEIGHTS } from "@/lib/engine/config";
import type {
  EngineEmployee,
  EngineInput,
  EngineResult,
  EngineStore,
} from "@/lib/engine/types";
import type { TrafficPatternData } from "@/lib/validation/traffic-pattern";

// Store opens 08:00–16:00 → blocks 16..31 (16 blocks, 8h).
const OPEN_START = 16;
const OPEN_END = 32;

function store(overrides: Partial<EngineStore> = {}): EngineStore {
  return {
    id: "store-a",
    openTime: "08:00",
    closeTime: "16:00",
    minStaffCapacity: 1,
    peakStaffCapacity: 2,
    peakTrafficRatio: 1.5,
    minShiftMinutes: 240,
    ...overrides,
  };
}

function emp(
  id: string,
  rank: EngineEmployee["rank"],
  overrides: Partial<EngineEmployee> = {},
): EngineEmployee {
  return {
    id,
    name: id,
    rank,
    weeklyContractHours: 40,
    maxDailyHours: 8,
    ...overrides,
  };
}

function input(overrides: Partial<EngineInput> = {}): EngineInput {
  return {
    storeId: "store-a",
    weekStartIso: "2026-07-06",
    store: store(),
    employees: [],
    unavailable: [],
    crossStoreBusy: [],
    traffic: null,
    ...overrides,
  };
}

/** Traffic pattern where `spikes` blocks are busy and the rest are quiet. */
function trafficWithSpikes(spikes: number[], busy = 100, quiet = 10): TrafficPatternData {
  const day = new Array(48).fill(0);
  for (let b = OPEN_START; b < OPEN_END; b++) day[b] = spikes.includes(b) ? busy : quiet;
  return {
    version: 1,
    unit: "customers_per_half_hour",
    days: Array.from({ length: 7 }, () => [...day]),
  };
}

/** Who is on shift in each (day, block), from the engine's assignments. */
function occupancy(result: EngineResult): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const a of result.assignments) {
    for (let b = a.startBlock; b < a.endBlock; b++) {
      const key = `${a.dayIndex}:${b}`;
      map.set(key, [...(map.get(key) ?? []), a.userId]);
    }
  }
  return map;
}

/** PRD §6.1: no block may contain a RANK_2 without a RANK_1. */
function expectRank2AlwaysAnchored(result: EngineResult, employees: EngineEmployee[]): void {
  const rankOf = new Map(employees.map((e) => [e.id, e.rank]));
  for (const [key, ids] of occupancy(result)) {
    const hasRank2 = ids.some((id) => rankOf.get(id) === "RANK_2");
    if (!hasRank2) continue;
    const hasRank1 = ids.some((id) => rankOf.get(id) === "RANK_1");
    expect(hasRank1, `block ${key} has a Rank 2 with no Rank 1: ${ids.join(", ")}`).toBe(true);
  }
}

describe("engine — happy path", () => {
  const employees = [emp("mike", "RANK_1"), emp("sarah", "RANK_1"), emp("anna", "RANK_2", { weeklyContractHours: 30 })];

  it("covers base demand with no gaps and never leaves a Rank 2 alone", () => {
    const result = generateWeekSchedule(input({ employees }));

    expect(result.gaps).toHaveLength(0);
    expect(result.stats.coverageRatio).toBe(1);
    expect(result.assignments.length).toBeGreaterThan(0);
    expectRank2AlwaysAnchored(result, employees);
  });

  it("reports no conflicts from its own shared-validator pass", () => {
    const result = generateWeekSchedule(input({ employees }));
    const hard = result.conflicts.filter((c) => c.type !== "overtime");
    expect(hard).toEqual([]);
  });

  it("prefers continuous shifts: at most one interval per employee per day", () => {
    const result = generateWeekSchedule(input({ employees }));
    const perDay = new Map<string, number>();
    for (const a of result.assignments) {
      const key = `${a.userId}:${a.dayIndex}`;
      perDay.set(key, (perDay.get(key) ?? 0) + 1);
    }
    expect([...perDay.values()].every((count) => count === 1)).toBe(true);
  });

  it("never exceeds each employee's maximum daily hours", () => {
    const result = generateWeekSchedule(input({ employees }));
    const perDay = new Map<string, number>();
    for (const a of result.assignments) {
      const key = `${a.userId}:${a.dayIndex}`;
      perDay.set(key, (perDay.get(key) ?? 0) + (a.endBlock - a.startBlock) * 0.5);
    }
    for (const [key, hours] of perDay) {
      const userId = key.split(":")[0];
      const maxDaily = employees.find((e) => e.id === userId)!.maxDailyHours;
      expect(hours, `${key} works ${hours}h`).toBeLessThanOrEqual(maxDaily);
    }
  });
});

describe("engine — Rank 2 never alone (§6.1)", () => {
  it("leaves demand uncovered rather than scheduling a lone Rank 2", () => {
    const employees = [emp("anna", "RANK_2")];
    const result = generateWeekSchedule(input({ employees }));

    expect(result.assignments).toEqual([]);
    expect(result.gaps.length).toBe(7); // one coalesced gap run per day
    expect(result.gaps[0]).toMatchObject({
      dayIndex: 0,
      startBlock: OPEN_START,
      endBlock: OPEN_END,
      missingCapacity: 1,
    });
    expect(result.trace.some((e) => e.kind === "gap" && /Rank 1/.test(e.reason))).toBe(true);
  });

  it("schedules a Rank 2 only inside the window a Rank 1 covers", () => {
    // Peak demand of 2.0 needs the junior's 0.5, but only while anchored.
    const employees = [
      emp("sarah", "RANK_1", { maxDailyHours: 6 }),
      emp("anna", "RANK_2"),
      emp("carlos", "RANK_2"),
    ];
    const result = generateWeekSchedule(
      input({ employees, traffic: trafficWithSpikes([16, 17, 18, 19, 20, 21, 22, 23]) }),
    );
    expectRank2AlwaysAnchored(result, employees);
  });
});

describe("engine — resilient failure (§6.4)", () => {
  it("returns gaps instead of throwing when coverage is impossible", () => {
    const employees = [emp("solo", "RANK_1", { maxDailyHours: 4 })];
    const result = generateWeekSchedule(input({ employees }));

    expect(result.assignments).toHaveLength(7); // 4h/day, the daily cap
    expect(result.gaps.length).toBe(7);
    for (const gap of result.gaps) {
      expect(gap.missingCapacity).toBe(1);
      expect(gap.endBlock - gap.startBlock).toBe(8); // the uncovered 4h
    }
    expect(result.stats.coverageRatio).toBeCloseTo(0.5, 5);
  });

  it("records gap hours and count in the stats", () => {
    const result = generateWeekSchedule(input({ employees: [emp("anna", "RANK_2")] }));
    expect(result.stats.gapCount).toBe(7);
    expect(result.stats.gapHours).toBe(56); // 8h × 7 days
    expect(result.stats.assignedShifts).toBe(0);
  });
});

describe("engine — max 2 visits per day (§6.2)", () => {
  it("covers at most two demand islands per day and gaps the third", () => {
    // Off-peak demand is zero, so only the three spikes require staff.
    const employees = [emp("solo", "RANK_1")];
    const result = generateWeekSchedule(
      input({
        store: store({ minStaffCapacity: 0, peakStaffCapacity: 1, minShiftMinutes: 30 }),
        employees,
        traffic: trafficWithSpikes([16, 20, 24]),
      }),
    );

    const monday = result.assignments.filter((a) => a.dayIndex === 0);
    expect(monday).toHaveLength(2);
    expect(monday.map((a) => a.startBlock)).toEqual([16, 20]);

    const mondayGaps = result.gaps.filter((g) => g.dayIndex === 0);
    expect(mondayGaps).toEqual([
      { dayIndex: 0, startBlock: 24, endBlock: 25, missingCapacity: 1 },
    ]);
  });
});

describe("engine — availability and cross-store commitments", () => {
  it("never schedules an employee during an availability constraint", () => {
    const employees = [emp("sarah", "RANK_1"), emp("mike", "RANK_1")];
    const result = generateWeekSchedule(
      input({
        employees,
        unavailable: [
          { userId: "sarah", type: "VACATION", dayIndex: 2, startBlock: 0, endBlock: 48 },
        ],
      }),
    );

    const sarahOnWednesday = result.assignments.filter(
      (a) => a.userId === "sarah" && a.dayIndex === 2,
    );
    expect(sarahOnWednesday).toEqual([]);
    // Mike still covers the day, so no gap appears.
    expect(result.gaps.filter((g) => g.dayIndex === 2)).toEqual([]);
  });

  it("never schedules over a shift at another store (§6.5)", () => {
    const employees = [emp("sarah", "RANK_1")];
    const result = generateWeekSchedule(
      input({
        employees,
        crossStoreBusy: [{ userId: "sarah", dayIndex: 1, startBlock: 16, endBlock: 24 }],
      }),
    );

    const tuesday = result.assignments.filter((a) => a.dayIndex === 1);
    for (const shift of tuesday) {
      expect(shift.startBlock).toBeGreaterThanOrEqual(24);
    }
    expect(result.conflicts.filter((c) => c.type === "overlap")).toEqual([]);
  });
});

describe("engine — peaks and traffic (§6.3)", () => {
  it("raises the required capacity in high-traffic blocks", () => {
    const employees = [emp("sarah", "RANK_1"), emp("mike", "RANK_1"), emp("anna", "RANK_2")];
    const peakBlocks = [16, 17, 18, 19];
    const result = generateWeekSchedule(
      input({ employees, traffic: trafficWithSpikes(peakBlocks) }),
    );

    const staffing = occupancy(result);
    for (const block of peakBlocks) {
      const ids = staffing.get(`0:${block}`) ?? [];
      const capacity = ids.reduce(
        (sum, id) => sum + (employees.find((e) => e.id === id)!.rank === "RANK_1" ? 1 : 0.5),
        0,
      );
      expect(capacity, `block ${block} capacity`).toBeGreaterThanOrEqual(2);
    }
    expect(result.gaps).toEqual([]);
  });

  it("falls back to base staffing and warns when no traffic pattern exists", () => {
    const result = generateWeekSchedule(input({ employees: [emp("sarah", "RANK_1")], traffic: null }));
    expect(result.stats.warnings.join(" ")).toContain("No active traffic pattern");
    expect(result.trace.some((e) => e.kind === "warning")).toBe(true);
  });
});

describe("engine — determinism and traceability", () => {
  const employees = [emp("sarah", "RANK_1"), emp("mike", "RANK_1"), emp("anna", "RANK_2")];

  it("produces identical output for identical input", () => {
    const first = generateWeekSchedule(input({ employees }));
    const second = generateWeekSchedule(input({ employees }));
    expect(second.assignments).toEqual(first.assignments);
    expect(second.gaps).toEqual(first.gaps);
    expect(second.trace).toEqual(first.trace);
  });

  it("every decision's weight breakdown sums to its score", () => {
    const result = generateWeekSchedule(input({ employees }), DEFAULT_WEIGHTS);
    const decisions = result.trace.filter((e) => e.kind === "decision");
    expect(decisions.length).toBeGreaterThan(0);
    for (const decision of decisions) {
      if (decision.kind !== "decision") continue;
      for (const candidate of decision.candidates) {
        const sum = Object.values(candidate.breakdown).reduce((a, b) => a + b, 0);
        expect(sum).toBeCloseTo(candidate.score, 6);
      }
    }
  });

  it("logs the chosen candidate among the traced candidates", () => {
    const result = generateWeekSchedule(input({ employees }));
    for (const entry of result.trace) {
      if (entry.kind !== "decision") continue;
      expect(entry.candidates.map((c) => c.userId)).toContain(entry.chosen.userId);
    }
  });
});

describe("engine — input validation", () => {
  it("rejects a malformed week", () => {
    expect(() => generateWeekSchedule(input({ weekStartIso: "6 July" }))).toThrow();
  });

  it("rejects a traffic pattern with the wrong number of blocks", () => {
    const broken = {
      version: 1,
      unit: "customers_per_half_hour",
      days: Array.from({ length: 7 }, () => new Array(47).fill(0)),
    } as unknown as TrafficPatternData;
    expect(() => generateWeekSchedule(input({ traffic: broken }))).toThrow();
  });
});
