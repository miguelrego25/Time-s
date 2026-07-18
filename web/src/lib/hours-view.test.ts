import { describe, expect, it } from "vitest";

import {
  buildHoursBankWeeks,
  formatHours,
  formatSignedHours,
  totalHoursBank,
  type BuildHoursBankInput,
} from "@/lib/hours-view";

// All dates built with Date.UTC, per the UTC-as-wall-time convention.

const WEEK_1 = new Date(Date.UTC(2026, 5, 22)); // Mon 2026-06-22 (completed)
const WEEK_2 = new Date(Date.UTC(2026, 5, 29)); // Mon 2026-06-29 (completed)
const CURRENT = new Date(Date.UTC(2026, 6, 6)); // Mon 2026-07-06 (in progress)
const FUTURE = new Date(Date.UTC(2026, 6, 13)); // Mon 2026-07-13 (published ahead)

const HOME = "store-downtown";
const OTHER = "store-westside";

/** A shift of `hours` starting 06:00 on `weekStart` + `dayIndex`. */
function shift(weekStart: Date, dayIndex: number, hours: number) {
  const startsAt = new Date(weekStart.getTime() + dayIndex * 86_400_000 + 6 * 3_600_000);
  return { startsAt, endsAt: new Date(startsAt.getTime() + hours * 3_600_000), weekStart };
}

function input(overrides: Partial<BuildHoursBankInput>): BuildHoursBankInput {
  return {
    homeStoreId: HOME,
    weeklyContractHours: 40,
    shifts: [],
    publishedWeeks: [],
    currentMonday: CURRENT,
    ...overrides,
  };
}

describe("buildHoursBankWeeks", () => {
  it("groups shifts by published week and sums their durations", () => {
    const weeks = buildHoursBankWeeks(
      input({
        shifts: [shift(WEEK_1, 0, 8), shift(WEEK_1, 1, 7.5), shift(WEEK_2, 2, 6)],
        publishedWeeks: [
          { storeId: HOME, weekStart: WEEK_1 },
          { storeId: HOME, weekStart: WEEK_2 },
        ],
      }),
    );

    expect(weeks.map((w) => w.weekParam)).toEqual(["2026-06-29", "2026-06-22"]); // newest first
    expect(weeks[1]).toMatchObject({ workedHours: 15.5, expectedHours: 40, delta: -24.5 });
    expect(weeks[0]).toMatchObject({ workedHours: 6, expectedHours: 40, delta: -34 });
  });

  it("owes contract hours only for weeks the HOME store published", () => {
    // Borrowed by another store in a week the home store never published:
    // the hours worked count, but no contract debt is created.
    const weeks = buildHoursBankWeeks(
      input({
        shifts: [shift(WEEK_1, 0, 5)],
        publishedWeeks: [{ storeId: OTHER, weekStart: WEEK_1 }],
      }),
    );

    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ workedHours: 5, expectedHours: 0, delta: 5 });
  });

  it("creates debt for a published home week with zero shifts", () => {
    const weeks = buildHoursBankWeeks(
      input({ publishedWeeks: [{ storeId: HOME, weekStart: WEEK_1 }] }),
    );

    expect(weeks).toHaveLength(1);
    expect(weeks[0]).toMatchObject({ workedHours: 0, expectedHours: 40, delta: -40 });
  });

  it("flags the current week as in progress and ignores future weeks", () => {
    const weeks = buildHoursBankWeeks(
      input({
        shifts: [shift(CURRENT, 0, 8), shift(FUTURE, 0, 8)],
        publishedWeeks: [
          { storeId: HOME, weekStart: CURRENT },
          { storeId: HOME, weekStart: FUTURE },
        ],
      }),
    );

    expect(weeks).toHaveLength(1); // the future week never appears
    expect(weeks[0]).toMatchObject({ weekParam: "2026-07-06", inProgress: true });
  });

  it("owes nothing to a user without a home store (e.g. a global admin)", () => {
    const weeks = buildHoursBankWeeks(
      input({ homeStoreId: null, publishedWeeks: [{ storeId: HOME, weekStart: WEEK_1 }] }),
    );

    expect(weeks).toHaveLength(0);
  });
});

describe("totalHoursBank", () => {
  it("accumulates completed weeks only, leaving the in-progress week out", () => {
    const weeks = buildHoursBankWeeks(
      input({
        weeklyContractHours: 20,
        shifts: [shift(WEEK_1, 0, 24), shift(WEEK_2, 0, 18), shift(CURRENT, 0, 4)],
        publishedWeeks: [
          { storeId: HOME, weekStart: WEEK_1 },
          { storeId: HOME, weekStart: WEEK_2 },
          { storeId: HOME, weekStart: CURRENT },
        ],
      }),
    );

    // (24 − 20) + (18 − 20) = +2; the current week's −16 must not count yet.
    expect(totalHoursBank(weeks)).toEqual({
      balance: 2,
      workedHours: 42,
      expectedHours: 40,
      weeksCounted: 2,
    });
  });

  it("is all zeros when nothing was ever published", () => {
    expect(totalHoursBank([])).toEqual({
      balance: 0,
      workedHours: 0,
      expectedHours: 0,
      weeksCounted: 0,
    });
  });
});

describe("formatting", () => {
  it("formats plain and signed hour amounts", () => {
    expect(formatHours(38)).toBe("38h");
    expect(formatHours(4.5)).toBe("4.5h");
    expect(formatSignedHours(4.5)).toBe("+4.5h");
    expect(formatSignedHours(-3)).toBe("-3h");
    expect(formatSignedHours(0)).toBe("0h");
  });
});
