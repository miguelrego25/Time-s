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
 */
export type ConflictType = "overlap" | "overtime" | "rank2_alone" | "unavailable";

export interface ShiftConflict {
  type: ConflictType;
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
  timeRange: string;
  label: string;
  tone: ShiftTone;
  conflict?: ShiftConflict;
}

export interface ScheduleDay {
  /** Column header label, e.g. "MON 21". */
  label: string;
  isToday?: boolean;
  isWeekend?: boolean;
}

export interface NavItem {
  label: string;
  icon: string;
}

export interface StoreOption {
  id: string;
  name: string;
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
  status: ScheduleStatusView;
}
