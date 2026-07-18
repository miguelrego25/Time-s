import { describe, expect, it } from "vitest";

import {
  addDaysUTC,
  buildScheduleDays,
  dateAtBlock,
  dateAtMinutes,
  dayIndexOf,
  daysBetweenUTC,
  durationHours,
  formatShiftRange,
  formatTime12h,
  formatWeekLabel,
  formatWeekParam,
  isoDateToUTC,
  isSameCalendarDayUTC,
  minutesIntoDay,
  mondayOfUTC,
  parseHHmm,
  parseWeekParam,
} from "@/lib/dates";

// All expectations are built with Date.UTC so the suite fails loudly on any
// host timezone (the point of the UTC-as-wall-time convention on Windows).

const MONDAY = new Date(Date.UTC(2026, 6, 6)); // Mon 2026-07-06

describe("mondayOfUTC", () => {
  it("snaps every weekday to that week's Monday", () => {
    expect(mondayOfUTC(new Date(Date.UTC(2026, 6, 9)))).toEqual(MONDAY); // Thu
    expect(mondayOfUTC(new Date(Date.UTC(2026, 6, 12)))).toEqual(MONDAY); // Sun
    expect(mondayOfUTC(MONDAY)).toEqual(MONDAY);
  });

  it("drops any time-of-day component", () => {
    expect(mondayOfUTC(new Date(Date.UTC(2026, 6, 8, 23, 30)))).toEqual(MONDAY);
  });
});

describe("parseWeekParam", () => {
  it("parses and snaps to Monday", () => {
    expect(parseWeekParam("2026-07-09")).toEqual(MONDAY);
    expect(parseWeekParam("2026-07-06")).toEqual(MONDAY);
  });

  it("rejects malformed or impossible input", () => {
    expect(parseWeekParam(undefined)).toBeNull();
    expect(parseWeekParam("next-week")).toBeNull();
    expect(parseWeekParam("2026-7-6")).toBeNull();
  });

  it("round-trips through formatWeekParam", () => {
    expect(formatWeekParam(parseWeekParam("2026-07-09")!)).toBe("2026-07-06");
  });
});

describe("block/minute arithmetic", () => {
  it("parseHHmm converts store opening hours", () => {
    expect(parseHHmm("06:00")).toBe(360);
    expect(parseHHmm("20:00")).toBe(1200);
    expect(parseHHmm("07:30")).toBe(450);
  });

  it("dateAtBlock lands on the exact UTC wall time", () => {
    // Tuesday, block 12 = 06:00.
    expect(dateAtBlock(MONDAY, 1, 12)).toEqual(new Date(Date.UTC(2026, 6, 7, 6, 0)));
    // Sunday, block 47 = 23:30.
    expect(dateAtBlock(MONDAY, 6, 47)).toEqual(new Date(Date.UTC(2026, 6, 12, 23, 30)));
  });

  it("dateAtMinutes/minutesIntoDay/dayIndexOf invert each other", () => {
    const shiftStart = dateAtMinutes(MONDAY, 4, 495); // Fri 08:15
    expect(shiftStart).toEqual(new Date(Date.UTC(2026, 6, 10, 8, 15)));
    expect(dayIndexOf(MONDAY, shiftStart)).toBe(4);
    expect(minutesIntoDay(shiftStart)).toBe(495);
  });

  it("durationHours supports fractional hours", () => {
    const start = dateAtMinutes(MONDAY, 0, 360);
    const end = dateAtMinutes(MONDAY, 0, 630);
    expect(durationHours(start, end)).toBe(4.5);
  });
});

describe("formatting", () => {
  it("formats 12-hour wall times incl. noon and midnight", () => {
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 6, 0)))).toBe("6:00 AM");
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 12, 0)))).toBe("12:00 PM");
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 0, 30)))).toBe("12:30 AM");
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 14, 5)))).toBe("2:05 PM");
  });

  it("formats shift ranges like the prototype", () => {
    expect(
      formatShiftRange(
        new Date(Date.UTC(2026, 6, 6, 6, 0)),
        new Date(Date.UTC(2026, 6, 6, 14, 0)),
      ),
    ).toBe("6:00 AM - 2:00 PM");
  });

  it("formats the toolbar week label, incl. month boundaries", () => {
    expect(formatWeekLabel(MONDAY)).toBe("Jul 6 - Jul 12");
    expect(formatWeekLabel(new Date(Date.UTC(2026, 5, 29)))).toBe("Jun 29 - Jul 5");
  });
});

describe("pt-PT locale formatting", () => {
  it("uses the 24h clock instead of AM/PM", () => {
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 6, 0)), "pt-PT")).toBe("06:00");
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 18, 30)), "pt-PT")).toBe("18:30");
    expect(formatTime12h(new Date(Date.UTC(2026, 6, 6, 0, 0)), "pt-PT")).toBe("00:00");
  });

  it("formats shift ranges in 24h", () => {
    expect(
      formatShiftRange(
        new Date(Date.UTC(2026, 6, 6, 6, 0)),
        new Date(Date.UTC(2026, 6, 6, 14, 0)),
        "pt-PT",
      ),
    ).toBe("06:00 - 14:00");
  });

  it("formats the week label with day-before-month order and PT month abbreviations", () => {
    expect(formatWeekLabel(MONDAY, "pt-PT")).toBe("6 Jul - 12 Jul");
    expect(formatWeekLabel(new Date(Date.UTC(2026, 5, 29)), "pt-PT")).toBe("29 Jun - 5 Jul");
  });

  it("labels the schedule grid columns with PT weekday abbreviations", () => {
    const days = buildScheduleDays(MONDAY, "2026-07-08", "pt-PT");
    expect(days.map((d) => d.label)).toEqual([
      "SEG 6", "TER 7", "QUA 8", "QUI 9", "SEX 10", "SÁB 11", "DOM 12",
    ]);
  });
});

describe("buildScheduleDays", () => {
  it("labels the seven columns and flags weekend + today", () => {
    const days = buildScheduleDays(MONDAY, "2026-07-08");
    expect(days.map((d) => d.label)).toEqual([
      "MON 6", "TUE 7", "WED 8", "THU 9", "FRI 10", "SAT 11", "SUN 12",
    ]);
    expect(days.map((d) => d.isWeekend)).toEqual([
      false, false, false, false, false, true, true,
    ]);
    expect(days.findIndex((d) => d.isToday)).toBe(2);
  });

  it("marks no day as today when the visible week is another week", () => {
    const days = buildScheduleDays(MONDAY, "2026-07-15");
    expect(days.every((d) => !d.isToday)).toBe(true);
  });
});

describe("isoDateToUTC/addDaysUTC", () => {
  it("builds UTC midnights and shifts whole days", () => {
    expect(isoDateToUTC("2026-07-06").getTime()).toBe(Date.UTC(2026, 6, 6));
    expect(addDaysUTC(MONDAY, 7)).toEqual(new Date(Date.UTC(2026, 6, 13)));
  });
});

describe("daysBetweenUTC", () => {
  it("counts whole days forward and backward", () => {
    expect(daysBetweenUTC(MONDAY, addDaysUTC(MONDAY, 5))).toBe(5);
    expect(daysBetweenUTC(addDaysUTC(MONDAY, 5), MONDAY)).toBe(-5);
    expect(daysBetweenUTC(MONDAY, MONDAY)).toBe(0);
  });
});

describe("isSameCalendarDayUTC", () => {
  it("requires an exact year match by default", () => {
    expect(isSameCalendarDayUTC(new Date(Date.UTC(2026, 11, 25)), new Date(Date.UTC(2026, 11, 25)))).toBe(
      true,
    );
    expect(isSameCalendarDayUTC(new Date(Date.UTC(2026, 11, 25)), new Date(Date.UTC(2027, 11, 25)))).toBe(
      false,
    );
  });

  it("ignores the year when asked, for recurring holidays", () => {
    expect(
      isSameCalendarDayUTC(new Date(Date.UTC(2026, 11, 25)), new Date(Date.UTC(2019, 11, 25)), {
        ignoreYear: true,
      }),
    ).toBe(true);
  });

  it("still rejects a different month or day", () => {
    expect(
      isSameCalendarDayUTC(new Date(Date.UTC(2026, 11, 25)), new Date(Date.UTC(2026, 11, 24)), {
        ignoreYear: true,
      }),
    ).toBe(false);
  });
});
