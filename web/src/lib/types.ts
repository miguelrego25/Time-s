/**
 * Presentational types for Phase 1 (static UI).
 * These mirror the high-level entities in the PRD (User, Shift, Schedule)
 * but only carry what the Schedule Builder screen needs to render.
 */

/** Accent used by employee categories and their shift cards. */
export type AccentColor = "primary" | "tertiary";

/**
 * Visual tone of a shift card; `error` marks a conflicting shift and
 * `warning` marks an unassigned gap slot awaiting manual resolution (§6.4).
 */
export type ShiftTone = AccentColor | "error" | "warning";

/**
 * Conflicts are never persisted — they are recomputed from the raw shifts on
 * every read by the shared validator (lib/engine/validation.ts).
 * - `overlap`: the employee has two shifts (any store) sharing time (§6.5)
 * - `overtime`: weekly assigned hours exceed the contract
 * - `rank2_alone`: a RANK_2 is on shift with no RANK_1 present (§6.1)
 * - `unavailable`: the shift intersects an AvailabilityConstraint
 *
 * NOTE: this union is consumed by the engine validator (lib/engine/validation.ts,
 * off-limits); keep it exactly in sync with that module. Conflicts detectable
 * only on the read/edit path live in `ManualConflictType` below instead.
 */
export type ConflictType = "overlap" | "overtime" | "rank2_alone" | "unavailable";

/**
 * Locale-neutral description of a conflict message, carried alongside the
 * (English, historical) `message` string so the UI can render a translated
 * version without the validator itself depending on a locale/dictionary
 * (lib/engine/validation.ts must stay pure/deterministic — see PROJECT_ENGINE.md).
 * Raw `Date`/`number` values, not pre-formatted strings, so the renderer can
 * format times/hours in the viewer's own locale (24h clock, decimal comma…).
 * `key` doubles as a discriminant for `translateConflict` (lib/i18n/conflict-messages.ts).
 */
export type ConflictI18n =
  | { key: "overlap"; otherStart: Date; otherEnd: Date; elsewhere: boolean }
  | { key: "unavailable"; constraintType: string }
  | { key: "rank2Alone"; from: Date }
  | { key: "overtimeWeekly"; workedHours: number; contract: number }
  | { key: "overtimeDaily"; workedHours: number; max: number }
  | { key: "tooManyShifts"; count: number; max: number };

export interface ShiftConflict {
  type: ConflictType;
  /** English fallback; unused by the UI once callers translate via `i18n`. */
  message: string;
  i18n: ConflictI18n;
}

/**
 * Conflicts the shared engine validator does not (and need not) detect,
 * flagged only on the manual-edit path (Phase 4) by pure checkers in lib/.
 * - `too_many_shifts`: a manual create put a 3rd shift on one employee's day.
 *   The engine enforces "max 2 store visits/day" (§6.2) structurally, so its
 *   validator never needed this — but click-to-create can create it.
 */
export type ManualConflictType = "too_many_shifts";

/** Every conflict a shift card can surface: engine-validated plus manual. */
export type ViewConflictType = ConflictType | ManualConflictType;

export interface ViewShiftConflict {
  type: ViewConflictType;
  message: string;
}

export interface Employee {
  id: string;
  name: string;
  role: string;
  initials: string;
  isOnline?: boolean;
  assignedHours: number;
  contractedHours: number;
}

export interface EmployeeGroup {
  id: string;
  label: string;
  accent: AccentColor;
  employees: Employee[];
}

export interface Shift {
  id: string;
  employeeId: string;
  /** 0 = first day of the visible week (Monday). */
  dayIndex: number;
  /**
   * Canonical time as 30-min block indices within the day (0–48, end
   * exclusive). Carried alongside `timeRange` so the manual editor can seed its
   * start/end fields from a card without re-parsing the display string.
   */
  startBlock: number;
  endBlock: number;
  timeRange: string;
  label: string;
  tone: ShiftTone;
  conflict?: ViewShiftConflict;
}

/**
 * A candidate employee for filling a gap, precomputed server-side (§6.4).
 * Ineligible candidates are still listed (disabled, with a reason) so the
 * manager sees why an option is unavailable.
 */
export interface GapCandidate {
  id: string;
  name: string;
  initials: string;
  accent: AccentColor;
  /** False when a hard rule (overlap, unavailable, Rank 2 alone) forbids it. */
  eligible: boolean;
  /** Present when `eligible` is false: the reason the option is disabled. */
  reason?: string;
  /** Home store name for a borrowed candidate (§6.5); absent for local staff. */
  storeName?: string;
}

export interface ScheduleDay {
  /** Column header label, e.g. "MON 21". */
  label: string;
  isToday?: boolean;
  isWeekend?: boolean;
}

/** The RBAC roles (mirrors Prisma's UserRole; kept local so these
 *  presentational types stay decoupled from the generated client).
 *  HR — user decision 2026-07-16: global role (like ADMIN), starts with
 *  onboarding (creating new roster rows) as its only responsibility. */
export type Role = "ADMIN" | "MANAGER" | "EMPLOYEE" | "HR";

/** Keys into Dictionary["nav"] (lib/i18n/dictionaries/en.ts) — kept local to
 *  avoid a runtime import of the dictionary module from this presentational
 *  types file. */
export type NavKey =
  | "dashboard"
  | "stores"
  | "employees"
  | "onboarding"
  | "schedules"
  | "hoursBank"
  | "availability"
  | "vacation"
  | "analytics"
  | "settings"
  | "home"
  | "alerts";

export interface NavItem {
  labelKey: NavKey;
  icon: string;
  /** Real route, or "#" for a not-yet-built section (inert link). */
  href: string;
  /**
   * Roles allowed to see this item (Phase 5.3). Omitted = visible to all.
   * Navigation is cosmetic least-privilege; the pages/actions enforce access.
   */
  roles?: Role[];
}

export interface StoreOption {
  id: string;
  name: string;
}

/** One row on the ADMIN-only Stores screen (a view of a `Store` row). */
export interface StoreSummary {
  id: string;
  name: string;
  /** "HH:mm" 24h local time, as stored (see schema comment on Store). */
  openTime: string;
  closeTime: string;
  employeeCount: number;
  managerCount: number;
}

/** Rank as stored in the DB (mirrors Prisma's Rank; kept local like `Role`). */
export type EmployeeRank = "RANK_1" | "RANK_2";

/** Contract kind as stored in the DB (mirrors Prisma's ContractType). */
export type ContractType = "FULL_TIME" | "PART_TIME";

/** One roster entry on the Employees screen (a view of a `User` row). */
export interface RosterEmployee {
  id: string;
  name: string;
  email: string;
  initials: string;
  role: Role;
  rank: EmployeeRank;
  contractType: ContractType;
  weeklyContractHours: number;
  maxDailyHours: number;
  /** Home store this person is assigned to; seeds the editor's store picker. */
  homeStoreId: string | null;
}

/** Employees grouped by rank for the roster, mirroring the sidebar grouping. */
export interface RosterGroup {
  id: string;
  label: string;
  accent: AccentColor;
  employees: RosterEmployee[];
}

/**
 * Hours-bank view types. Like conflicts, the bank is NEVER persisted — it is
 * recomputed on every read from PUBLISHED shifts vs. the weekly contract
 * (lib/hours-view.ts holds the pure math; lib/hours-data.ts loads the rows).
 */

/** One week's ledger line in a user's hours bank. */
export interface HoursBankWeek {
  /** Monday of the week as "YYYY-MM-DD" (URL param format). */
  weekParam: string;
  /** "Jul 6 - Jul 12" — same label the schedule toolbar uses. */
  weekLabel: string;
  /** Hours worked in PUBLISHED schedules that week, across ALL stores (§6.5). */
  workedHours: number;
  /** Contract hours owed that week (0 when the home store published nothing). */
  expectedHours: number;
  /** workedHours − expectedHours. */
  delta: number;
  /** True for the current (not yet finished) week — excluded from the balance. */
  inProgress: boolean;
}

/** Accumulated totals over the COMPLETED weeks of a user's hours bank. */
export interface HoursBankTotals {
  /** Σ delta over completed weeks: >0 = hours owed to the employee. */
  balance: number;
  workedHours: number;
  expectedHours: number;
  /** How many completed weeks entered the balance. */
  weeksCounted: number;
}

/** One employee's row on the manager/admin hours-bank overview. */
export interface HoursBankSummary extends HoursBankTotals {
  userId: string;
  name: string;
  initials: string;
  role: Role;
  rank: EmployeeRank;
  weeklyContractHours: number;
}

/** Employees of one store on the overview (admin sees one group per store). */
export interface HoursBankStoreGroup {
  storeId: string;
  storeName: string;
  employees: HoursBankSummary[];
}

/** Full per-week breakdown for one user (own view, or drill-down). */
export interface HoursBankDetail extends HoursBankTotals {
  userId: string;
  name: string;
  initials: string;
  role: Role;
  rank: EmployeeRank;
  weeklyContractHours: number;
  homeStoreId: string | null;
  /** Home store name, or null for store-less users (e.g. a global admin). */
  storeName: string | null;
  /** Newest first; includes the in-progress current week when it has data. */
  weeks: HoursBankWeek[];
}

/** The four per-store scheduling parameters editable on the Settings screen (Step 4.3). */
export interface StoreSettings {
  id: string;
  name: string;
  minStaffCapacity: number;
  peakStaffCapacity: number;
  peakTrafficRatio: number;
  minShiftMinutes: number;
  /** Coastal Heuristics — nudge staffing from next week's weather forecast (lib/weather/). */
  weatherAdjustmentEnabled: boolean;
}

/** Week status as shown in the toolbar; EMPTY = no Schedule row exists yet. */
export type ScheduleStatusView = "DRAFT" | "PUBLISHED" | "EMPTY";

/** Everything the Schedule Builder page needs, fully derived server-side. */
export interface ScheduleViewModel {
  stores: StoreOption[];
  storeId: string;
  storeName: string;
  /** Monday of the visible week as "YYYY-MM-DD" (URL param format). */
  weekParam: string;
  prevWeekParam: string;
  nextWeekParam: string;
  weekLabel: string;
  days: ScheduleDay[];
  groups: EmployeeGroup[];
  /** Assigned shifts, view-shaped. */
  shifts: Shift[];
  /** Gap shifts (`userId = null` rows) awaiting manual assignment (§6.4). */
  unassignedShifts: Shift[];
  /**
   * Eligible/ineligible employees for each gap, keyed by gap shift id.
   * Precomputed server-side so domain rules (§6.1/§6.5) never reach the client.
   */
  gapCandidates: Record<string, GapCandidate[]>;
  /**
   * Cross-store borrowing candidates for each gap (§6.5, Phase 4.2): employees
   * from OTHER stores, disabled when they overlap their home schedule.
   */
  gapCrossStoreCandidates: Record<string, GapCandidate[]>;
  status: ScheduleStatusView;
}
