import { describe, expect, it } from "vitest";

import {
  validateWeek,
  type ValidationInput,
  type ValidatorShift,
  type ValidatorUser,
} from "@/lib/engine/validation";

const WEEK = new Date(Date.UTC(2026, 6, 6)); // Mon 2026-07-06
const STORE = "store-a";
const OTHER_STORE = "store-b";

function at(day: number, hour: number, minute = 0): Date {
  return new Date(WEEK.getTime() + day * 86_400_000 + (hour * 60 + minute) * 60_000);
}

function user(id: string, rank: ValidatorUser["rank"], contract = 40): ValidatorUser {
  return { id, name: id, rank, weeklyContractHours: contract, maxDailyHours: 8 };
}

let shiftSeq = 0;
function shift(
  userId: string | null,
  day: number,
  fromHour: number,
  toHour: number,
  storeId = STORE,
): ValidatorShift {
  return {
    id: `s${++shiftSeq}`,
    userId,
    storeId,
    startsAt: at(day, fromHour),
    endsAt: at(day, toHour),
  };
}

function input(partial: Partial<ValidationInput>): ValidationInput {
  return {
    weekStart: WEEK,
    storeId: STORE,
    shifts: [],
    crossStoreShifts: [],
    users: [],
    constraints: [],
    ...partial,
  };
}

describe("validateWeek — clean schedules", () => {
  it("returns no conflicts for a legal week", () => {
    const senior = user("sarah", "RANK_1");
    const junior = user("anna", "RANK_2", 30);
    const conflicts = validateWeek(
      input({
        users: [senior, junior],
        shifts: [
          shift("sarah", 0, 6, 14),
          shift("anna", 0, 8, 13), // fully anchored by sarah
          shift("sarah", 1, 6, 14),
        ],
      }),
    );
    expect(conflicts.size).toBe(0);
  });

  it("ignores gap shifts (userId null) entirely", () => {
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2")],
        shifts: [shift(null, 5, 7, 12)],
      }),
    );
    expect(conflicts.size).toBe(0);
  });
});

describe("validateWeek — overlap (§6.5)", () => {
  it("flags both local shifts of an overlapping pair", () => {
    const s1 = shift("mike", 2, 8, 16);
    const s2 = shift("mike", 2, 14, 18);
    const conflicts = validateWeek(
      input({ users: [user("mike", "RANK_1", 60)], shifts: [s1, s2] }),
    );
    expect(conflicts.get(s1.id)?.[0].type).toBe("overlap");
    expect(conflicts.get(s2.id)?.[0].type).toBe("overlap");
  });

  it("flags a partial overlap with another store's shift on the local shift only", () => {
    const local = shift("mike", 3, 8, 14);
    const remote = shift("mike", 3, 12, 18, OTHER_STORE);
    const conflicts = validateWeek(
      input({
        users: [user("mike", "RANK_1", 60)],
        shifts: [local],
        crossStoreShifts: [remote],
      }),
    );
    const flagged = conflicts.get(local.id)!;
    expect(flagged[0].type).toBe("overlap");
    expect(flagged[0].message).toContain("another store");
    expect(conflicts.has(remote.id)).toBe(false);
  });

  it("does not flag back-to-back shifts", () => {
    const conflicts = validateWeek(
      input({
        users: [user("mike", "RANK_1", 60)],
        shifts: [shift("mike", 2, 6, 10), shift("mike", 2, 10, 14)],
      }),
    );
    expect(conflicts.size).toBe(0);
  });
});

describe("validateWeek — unavailable", () => {
  it("flags a shift that intersects a vacation constraint", () => {
    const s = shift("anna", 4, 8, 13);
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2", 30), user("sarah", "RANK_1")],
        shifts: [s, shift("sarah", 4, 6, 14)],
        constraints: [
          { userId: "anna", type: "VACATION", startsAt: at(3, 0), endsAt: at(6, 0) },
        ],
      }),
    );
    expect(conflicts.get(s.id)?.some((c) => c.type === "unavailable")).toBe(true);
    expect(conflicts.get(s.id)?.[0].message).toContain("vacation");
  });

  it("does not flag a shift outside the constraint window", () => {
    const s = shift("anna", 0, 8, 13);
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2", 30), user("sarah", "RANK_1")],
        shifts: [s, shift("sarah", 0, 6, 14)],
        constraints: [
          { userId: "anna", type: "VACATION", startsAt: at(3, 0), endsAt: at(6, 0) },
        ],
      }),
    );
    expect(conflicts.size).toBe(0);
  });
});

describe("validateWeek — rank2_alone (§6.1)", () => {
  it("flags a RANK_2 covering blocks with no RANK_1 present", () => {
    const junior = shift("anna", 0, 6, 14);
    const senior = shift("sarah", 0, 10, 18); // anna alone 06:00–10:00
    const conflicts = validateWeek(
      input({
        users: [user("sarah", "RANK_1"), user("anna", "RANK_2", 40)],
        shifts: [junior, senior],
      }),
    );
    const flagged = conflicts.get(junior.id)!;
    expect(flagged.some((c) => c.type === "rank2_alone")).toBe(true);
    expect(flagged.find((c) => c.type === "rank2_alone")!.message).toContain("6:00 AM");
    expect(conflicts.has(senior.id)).toBe(false);
  });

  it("two juniors together still count as alone", () => {
    const j1 = shift("anna", 2, 8, 12);
    const j2 = shift("carlos", 2, 8, 12);
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2", 40), user("carlos", "RANK_2", 40)],
        shifts: [j1, j2],
      }),
    );
    expect(conflicts.get(j1.id)?.[0].type).toBe("rank2_alone");
    expect(conflicts.get(j2.id)?.[0].type).toBe("rank2_alone");
  });

  it("a RANK_1 at another store does NOT anchor this store", () => {
    const junior = shift("anna", 1, 8, 12);
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2", 40), user("sarah", "RANK_1")],
        shifts: [junior],
        crossStoreShifts: [shift("sarah", 1, 6, 14, OTHER_STORE)],
      }),
    );
    expect(conflicts.get(junior.id)?.[0].type).toBe("rank2_alone");
  });
});

describe("validateWeek — overtime and daily cap", () => {
  it("flags the shifts that tip the weekly total over the contract", () => {
    const users = [user("mike", "RANK_1", 20)];
    const early = shift("mike", 0, 6, 14); // 8h
    const mid = shift("mike", 1, 6, 14); // 16h
    const late = shift("mike", 2, 6, 14); // 24h > 20h
    const conflicts = validateWeek(input({ users, shifts: [early, mid, late] }));
    expect(conflicts.has(early.id)).toBe(false);
    expect(conflicts.has(mid.id)).toBe(false);
    expect(conflicts.get(late.id)?.[0].type).toBe("overtime");
  });

  it("counts cross-store hours toward the weekly total", () => {
    const local = shift("mike", 4, 6, 14); // 8h local
    const conflicts = validateWeek(
      input({
        users: [user("mike", "RANK_1", 12)],
        shifts: [local],
        crossStoreShifts: [shift("mike", 0, 6, 14, OTHER_STORE)], // 8h remote first
      }),
    );
    expect(conflicts.get(local.id)?.[0].type).toBe("overtime");
  });

  it("flags a single shift longer than maxDailyHours", () => {
    const marathon = shift("mike", 0, 6, 16); // 10h > 8h cap
    const conflicts = validateWeek(
      input({ users: [user("mike", "RANK_1", 60)], shifts: [marathon] }),
    );
    expect(
      conflicts.get(marathon.id)?.some((c) => c.message.includes("max daily")),
    ).toBe(true);
  });
});

describe("validateWeek — severity ordering", () => {
  it("puts the most severe conflict first for a multi-conflict shift", () => {
    // anna: overlapping shifts AND on vacation AND alone → overlap must lead.
    const a = shift("anna", 0, 6, 12);
    const b = shift("anna", 0, 10, 15);
    const conflicts = validateWeek(
      input({
        users: [user("anna", "RANK_2", 40)],
        shifts: [a, b],
        constraints: [
          { userId: "anna", type: "SICK_LEAVE", startsAt: at(0, 0), endsAt: at(1, 0) },
        ],
      }),
    );
    const list = conflicts.get(a.id)!;
    expect(list.length).toBeGreaterThanOrEqual(3);
    expect(list[0].type).toBe("overlap");
  });
});
