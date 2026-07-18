import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import {
  addDaysUTC,
  dateAtMinutes,
  formatWeekParam,
  isoDateToUTC,
  mondayOfCurrentWeek,
  parseHHmm,
} from "../src/lib/dates";
import {
  trafficPatternDataSchema,
  type TrafficPatternData,
} from "../src/lib/validation/traffic-pattern";

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

/**
 * Test dataset (Phase 3.1): two stores, six employees across both Ranks,
 * availability constraints and a demo DRAFT schedule on the CURRENT week
 * (so the app opens onto real data), plus an active traffic pattern for
 * Downtown. Westside intentionally has no traffic pattern — it exercises
 * the engine's base-staffing fallback in Phase 3.2.
 *
 * Idempotent: fixed ids + upserts for stores/users; week-scoped
 * delete-then-create for constraints, traffic patterns and shifts.
 */

// --- traffic curve ---------------------------------------------------------

type Segment = [from: string, to: string, customersPerHalfHour: number];

function dayCurve(segments: Segment[]): number[] {
  const blocks = new Array<number>(48).fill(0);
  for (const [from, to, value] of segments) {
    for (let b = parseHHmm(from) / 30; b < parseHHmm(to) / 30; b++) {
      blocks[b] = value;
    }
  }
  return blocks;
}

/**
 * Realistic bakery week for Downtown (open 06:00–20:00).
 * Weekdays: strong 07:30–10:30 morning rush, lunch bump, light evening pickup.
 * Weekend: much higher overall volume (per user guidance) with a long
 * late-morning peak — peak detection normalizes per day, so weekdays still
 * get their rush flagged and weekends aren't wall-to-wall "peak".
 */
function buildDowntownTraffic(): TrafficPatternData {
  const weekday = dayCurve([
    ["06:00", "07:30", 25],
    ["07:30", "10:30", 88], // morning peak (>= 1.5× weekday mean ≈ 73)
    ["10:30", "12:00", 45],
    ["12:00", "14:00", 62],
    ["14:00", "17:00", 28],
    ["17:00", "19:00", 46],
    ["19:00", "20:00", 15],
  ]);
  const saturday = dayCurve([
    ["06:00", "08:00", 40],
    ["08:00", "12:30", 105], // weekend rush (>= 1.5× Saturday mean ≈ 95)
    ["12:30", "14:00", 70],
    ["14:00", "17:00", 45],
    ["17:00", "20:00", 30],
  ]);
  const sunday = dayCurve([
    ["06:00", "08:00", 35],
    ["08:00", "12:00", 82],
    ["12:00", "14:00", 55],
    ["14:00", "18:00", 30],
    ["18:00", "20:00", 18],
  ]);
  // Validate with the same Zod schema the app uses (dogfooding the contract).
  return trafficPatternDataSchema.parse({
    version: 1,
    unit: "customers_per_half_hour",
    days: [weekday, weekday, weekday, weekday, weekday, saturday, sunday],
  });
}

// --- seed ------------------------------------------------------------------

async function main() {
  const weekStart = mondayOfCurrentWeek();

  const downtown = await prisma.store.upsert({
    where: { id: "store-downtown" },
    // Re-applied on every seed run so the demo toggle stays on even for a
    // database seeded before Coastal Heuristics existed.
    update: { weatherAdjustmentEnabled: true },
    create: {
      id: "store-downtown",
      name: "Downtown Bakery",
      openTime: "06:00",
      closeTime: "20:00",
      // Scheduling parameters use the schema defaults (1.0 / 2.0 / 1.5 / 240).
      // Coastal Heuristics is on here (has an active traffic pattern to
      // reshape) and off on Westside (schema default) — same intentional
      // asymmetry as the traffic pattern itself, see the module comment above.
      weatherAdjustmentEnabled: true,
    },
  });
  const westside = await prisma.store.upsert({
    where: { id: "store-westside" },
    update: {},
    create: {
      id: "store-westside",
      name: "Westside Cafe",
      openTime: "07:00",
      closeTime: "19:00",
    },
  });

  const users = [
    // Downtown
    {
      id: "user-sarah",
      name: "Sarah Jenkins",
      email: "sarah.jenkins@artisanbakeworks.test",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      homeStoreId: downtown.id,
    },
    {
      id: "user-mike",
      name: "Mike Chen",
      email: "mike.chen@artisanbakeworks.test",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      homeStoreId: downtown.id,
    },
    {
      id: "user-anna",
      name: "Anna Lee",
      email: "anna.lee@artisanbakeworks.test",
      rank: "RANK_2",
      contractType: "PART_TIME",
      weeklyContractHours: 30,
      homeStoreId: downtown.id,
    },
    {
      id: "user-carlos",
      name: "Carlos Pinto",
      email: "carlos.pinto@artisanbakeworks.test",
      rank: "RANK_2",
      contractType: "PART_TIME",
      weeklyContractHours: 20,
      homeStoreId: downtown.id,
    },
    // Westside
    {
      id: "user-beatriz",
      name: "Beatriz Costa",
      email: "beatriz.costa@artisanbakeworks.test",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      homeStoreId: westside.id,
    },
    {
      id: "user-diego",
      name: "Diego Alves",
      email: "diego.alves@artisanbakeworks.test",
      rank: "RANK_2",
      contractType: "PART_TIME",
      weeklyContractHours: 25,
      homeStoreId: westside.id,
    },
  ] as const;

  for (const user of users) {
    const { homeStoreId, ...data } = user;
    await prisma.user.upsert({
      where: { id: user.id },
      update: {},
      create: { ...data, role: "EMPLOYEE", maxDailyHours: 8, homeStoreId },
    });
  }
  const userIds = users.map((u) => u.id);

  // --- Fase 5.1 / 5.3 test accounts ------------------------------------------
  // Each links to a real Clerk sign-in by email (see lib/auth.ts's lazy sync).
  // ADMIN has no home store (global, matches every store per PRD §3); the
  // MANAGER is pinned to Downtown. The six seeded staff above are EMPLOYEEs.
  // To exercise all three roles with a single Clerk login, change your own
  // row's `role`/`homeStoreId` in db:studio (see HANDOVER Fase 5 notes).
  await prisma.user.upsert({
    where: { id: "user-admin-miguel" },
    update: {},
    create: {
      id: "user-admin-miguel",
      name: "Miguel Rego",
      email: "miguel.m.rego@gmail.com",
      role: "ADMIN",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      maxDailyHours: 8,
      homeStoreId: null,
    },
  });
  await prisma.user.upsert({
    where: { id: "user-manager-downtown" },
    update: {},
    create: {
      id: "user-manager-downtown",
      name: "Downtown Manager",
      email: "manager.downtown@artisanbakeworks.test",
      role: "MANAGER",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      maxDailyHours: 8,
      homeStoreId: downtown.id,
    },
  });
  // HR — user decision 2026-07-16: global role (no home store), same as
  // ADMIN. First responsibility is onboarding (creating new roster rows via
  // /onboarding); see lib/authz.ts::rolesAssignableBy.
  await prisma.user.upsert({
    where: { id: "user-hr-central" },
    update: {},
    create: {
      id: "user-hr-central",
      name: "Central HR",
      email: "hr@artisanbakeworks.test",
      role: "HR",
      rank: "RANK_1",
      contractType: "FULL_TIME",
      weeklyContractHours: 40,
      maxDailyHours: 8,
      homeStoreId: null,
    },
  });

  // --- availability constraints (current week; recreate for idempotency) ---
  const weekEnd = addDaysUTC(weekStart, 7);
  await prisma.availabilityConstraint.deleteMany({
    where: { userId: { in: userIds }, startsAt: { lt: weekEnd }, endsAt: { gt: weekStart } },
  });
  await prisma.availabilityConstraint.createMany({
    data: [
      {
        userId: "user-mike",
        type: "APPOINTMENT",
        startsAt: dateAtMinutes(weekStart, 2, parseHHmm("09:00")), // Wed 09:00
        endsAt: dateAtMinutes(weekStart, 2, parseHHmm("11:00")), // Wed 11:00
        reason: "Medical appointment",
      },
      {
        userId: "user-anna",
        type: "VACATION",
        startsAt: dateAtMinutes(weekStart, 3, 0), // Thu 00:00
        endsAt: dateAtMinutes(weekStart, 5, 0), // Sat 00:00 (Thu + Fri off)
        reason: "Vacation",
      },
    ],
  });

  // --- vacation requests (user decision 2026-07-16; fixed ids for idempotency,
  // dated outside the current demo week so they don't disturb the deliberate
  // Anna Lee conflict scenario below) --------------------------------------
  await prisma.vacationRequest.upsert({
    where: { id: "vacation-carlos-pending" },
    update: {},
    create: {
      id: "vacation-carlos-pending",
      userId: "user-carlos",
      storeId: downtown.id,
      startsAt: addDaysUTC(weekStart, 14),
      endsAt: addDaysUTC(weekStart, 17), // 3 days off, awaiting approval
      reason: "Praia com a família",
      status: "PENDING",
    },
  });
  await prisma.vacationRequest.upsert({
    where: { id: "vacation-mike-approved" },
    update: {},
    create: {
      id: "vacation-mike-approved",
      userId: "user-mike",
      storeId: downtown.id,
      startsAt: addDaysUTC(weekStart, 21),
      endsAt: addDaysUTC(weekStart, 26), // 5 days off, already reviewed
      reason: "Férias de verão",
      status: "APPROVED",
      reviewedAt: new Date(), // audit instant, not wall-time domain data
      reviewedById: "user-manager-downtown",
      reviewNote: "Aprovado — período tranquilo na loja.",
    },
  });

  // --- traffic pattern (Downtown only; latest one active) -------------------
  await prisma.trafficPattern.deleteMany({ where: { storeId: downtown.id } });
  await prisma.trafficPattern.create({
    data: {
      storeId: downtown.id,
      data: buildDowntownTraffic(),
      isActive: true,
    },
  });

  // --- holidays (global recurring national ones + one store-specific demo) --
  // Fixed ids + upsert, same idempotency pattern as stores/users above.
  // "Auto-Generate treats a holiday like a weekend day" (2026-07-14): see
  // lib/holidays.ts — these rows are just data, the traffic swap happens in
  // generateSchedule.
  const holidaySeeds = [
    { id: "holiday-new-year", date: "2026-01-01", name: "New Year's Day", recurring: true, storeId: null },
    { id: "holiday-christmas", date: "2026-12-25", name: "Christmas Day", recurring: true, storeId: null },
    { id: "holiday-portugal-day", date: "2026-06-10", name: "Portugal Day", recurring: true, storeId: null },
    // Store-specific example (a municipal holiday) — not recurring, since
    // movable/municipal dates are typically re-entered year to year.
    {
      id: "holiday-downtown-municipal",
      date: "2026-09-21",
      name: "Downtown Municipal Holiday",
      recurring: false,
      storeId: downtown.id,
    },
  ] as const;
  for (const h of holidaySeeds) {
    await prisma.holiday.upsert({
      where: { id: h.id },
      update: {},
      create: {
        id: h.id,
        date: isoDateToUTC(h.date),
        name: h.name,
        recurring: h.recurring,
        storeId: h.storeId,
      },
    });
  }

  // --- demo DRAFT schedule for Downtown, current week -----------------------
  // deleteMany + createMany (not upsert-per-shift): the @@unique on
  // [userId, startsAt, endsAt] treats NULL userId as distinct in Postgres,
  // so gap rows would duplicate on re-runs otherwise.
  const schedule = await prisma.schedule.upsert({
    where: { storeId_weekStart: { storeId: downtown.id, weekStart } },
    update: {},
    create: { storeId: downtown.id, weekStart, status: "DRAFT" },
  });
  await prisma.shift.deleteMany({ where: { scheduleId: schedule.id } });
  const shiftAt = (
    userId: string | null,
    day: number,
    from: string,
    to: string,
    roleLabel: string,
  ) => ({
    scheduleId: schedule.id,
    storeId: downtown.id,
    userId,
    startsAt: dateAtMinutes(weekStart, day, parseHHmm(from)),
    endsAt: dateAtMinutes(weekStart, day, parseHHmm(to)),
    roleLabel,
  });
  await prisma.shift.createMany({
    data: [
      shiftAt("user-sarah", 0, "06:00", "14:00", "Opening"),
      shiftAt("user-anna", 0, "08:00", "13:00", "Front of House"), // anchored by Sarah ✔
      shiftAt("user-sarah", 1, "06:00", "14:00", "Opening"),
      shiftAt("user-mike", 2, "12:00", "20:00", "Closing"),
      // Deliberate conflict demo: Anna is on vacation Thu–Fri, and no RANK_1
      // is present on Friday → shows `unavailable` + `rank2_alone` flags.
      shiftAt("user-anna", 4, "08:00", "13:00", "Front of House"),
      // Unfilled demand (§6.4): rendered as the amber "Unassigned" row.
      shiftAt(null, 5, "07:00", "12:00", "Unassigned"),
    ],
  });

  // --- summary ---------------------------------------------------------------
  const [storeCount, userCount, constraintCount, vacationCount, shiftCount] = await Promise.all([
    prisma.store.count(),
    prisma.user.count(),
    prisma.availabilityConstraint.count(),
    prisma.vacationRequest.count(),
    prisma.shift.count({ where: { scheduleId: schedule.id } }),
  ]);
  console.log(
    `Seeded ${storeCount} stores, ${userCount} users, ${constraintCount} constraints, ` +
      `${vacationCount} vacation requests; demo DRAFT schedule for week ${formatWeekParam(weekStart)} has ${shiftCount} shifts.`,
  );
  const summary = await prisma.user.findMany({
    select: { name: true, rank: true, contractType: true, weeklyContractHours: true, homeStoreId: true },
    orderBy: [{ homeStoreId: "asc" }, { name: "asc" }],
  });
  console.table(summary);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
