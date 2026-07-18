/**
 * Phase 5.3 — Role-Based Access Control and local multitenancy (store
 * isolation). One place that encodes *who may see or touch which store*, so
 * the same policy backs both UI rendering and the data layer (Server Actions
 * and loaders). Least privilege: callers must ask this module before any
 * Prisma transaction, never infer authority from the request.
 *
 * The three roles (PRD §3):
 *  - ADMIN   — global read + configuration across all stores.
 *  - MANAGER — total isolation to their home store: may operate the engine
 *              and edit only within it; every query is forced to that storeId.
 *  - EMPLOYEE— read-only, own store, published schedules only; may submit
 *              their own availability constraints and nothing else.
 *
 * `User` here is the internal roster record (from lib/auth.ts), already
 * linked to the Clerk identity — NOT the Clerk user object.
 */

import type { Role, StoreOption } from "@/lib/types";
import type { User } from "@/generated/prisma/client";

/** The subset of the roster record the policy needs. */
export type Principal = Pick<User, "id" | "role" | "homeStoreId">;

export function isAdmin(user: Principal): boolean {
  return user.role === "ADMIN";
}

export function isManager(user: Principal): boolean {
  return user.role === "MANAGER";
}

export function isEmployee(user: Principal): boolean {
  return user.role === "EMPLOYEE";
}

/**
 * HR — user decision 2026-07-16: global role (no home store, like ADMIN).
 * Starts with a single responsibility, onboarding (creating new roster rows);
 * everything else (schedules, stores, holidays, settings) stays admin/manager
 * territory unless explicitly extended later.
 */
export function isHR(user: Principal): boolean {
  return user.role === "HR";
}

/**
 * Stores this user may see in a picker. ADMIN sees all; MANAGER/EMPLOYEE see
 * only their home store (an ADMIN with no home store still sees everything).
 */
export function accessibleStores(user: Principal, allStores: StoreOption[]): StoreOption[] {
  if (isAdmin(user)) return allStores;
  return allStores.filter((s) => s.id === user.homeStoreId);
}

/** True if the user is allowed to *view* this store's data at all. */
export function canViewStore(user: Principal, storeId: string): boolean {
  if (isAdmin(user)) return true;
  return user.homeStoreId === storeId;
}

/**
 * Resolves the store the user should actually view, given what the URL asked
 * for. This is the isolation choke point: a non-admin is *forced* to their
 * home store regardless of a tampered `?store=` param. Returns null when the
 * user has no store to show (e.g. an ADMIN before any store exists, handled
 * by the caller's empty state, or a non-admin with no/invalid home store).
 */
export function resolveViewStoreId(
  user: Principal,
  requestedStoreId: string | undefined,
  allStores: StoreOption[],
): string | null {
  if (isAdmin(user)) {
    if (requestedStoreId && allStores.some((s) => s.id === requestedStoreId)) {
      return requestedStoreId;
    }
    return allStores[0]?.id ?? null;
  }
  // MANAGER / EMPLOYEE: pinned to their home store, ignoring the URL.
  const home = user.homeStoreId;
  return home && allStores.some((s) => s.id === home) ? home : null;
}

/**
 * May the user create/modify schedule data (publish, generate, move, assign
 * gaps) in this store? ADMIN anywhere; MANAGER only in their own store;
 * EMPLOYEE never.
 */
export function canEditSchedule(user: Principal, storeId: string): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) return user.homeStoreId === storeId;
  return false;
}

/**
 * May the user change this store's scheduling parameters (Settings)? ADMIN
 * anywhere; MANAGER only their own store (user decision 2026-07-11: the
 * parameters drive the engine the manager operates, so tuning them is a
 * modification within their jurisdiction); EMPLOYEE never.
 */
export function canConfigureStore(user: Principal, storeId: string): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) return user.homeStoreId === storeId;
  return false;
}

/**
 * May the user create or edit store records (Stores screen — name and
 * operating hours)? ADMIN only: creating/renaming stores is an org-structure
 * change (PRD §3.1 "Criação/Edição de Lojas"), distinct from
 * `canConfigureStore` (a MANAGER's own scheduling parameters on Settings).
 */
export function canManageStores(user: Principal): boolean {
  return isAdmin(user);
}

/**
 * May the user see this store's employee roster (Employees screen)? ADMIN
 * anywhere; MANAGER only their home store; EMPLOYEE never (the roster is an
 * admin-console surface, hidden from their navigation). Read-only listing —
 * distinct from `canConfigureStore`, which governs mutating store parameters.
 */
export function canViewRoster(user: Principal, storeId: string): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) return user.homeStoreId === storeId;
  return false;
}

/**
 * May the user edit an employee's record (Employees screen editor)? ADMIN for
 * anyone, anywhere; MANAGER only for employees homed at their own store;
 * EMPLOYEE never. This governs *whether* a row is editable at all — the
 * narrower question of which fields a MANAGER may change (not role, not home
 * store: those are privilege/org-structure changes reserved for ADMIN) is
 * enforced in the `updateEmployee` action, not here.
 */
export function canManageEmployee(user: Principal, employeeHomeStoreId: string | null): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) {
    return employeeHomeStoreId !== null && user.homeStoreId === employeeHomeStoreId;
  }
  return false;
}

/**
 * May the user see DRAFT (unpublished) schedules? ADMIN/MANAGER yes;
 * EMPLOYEE no — they only ever see a published week, so draft shift data is
 * never even loaded for them (see getScheduleData's includeDrafts).
 */
export function canSeeDrafts(user: Principal): boolean {
  return isAdmin(user) || isManager(user);
}

/**
 * May the user add/remove this holiday? A `null` `holidayStoreId` is a
 * global/national holiday — an org-wide policy call reserved for ADMIN, same
 * split as `canManageStores` vs `canConfigureStore`. A MANAGER may only
 * manage holidays scoped to their own store (e.g. a municipal holiday).
 * EMPLOYEE never.
 */
export function canManageHolidays(user: Principal, holidayStoreId: string | null): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) return holidayStoreId !== null && user.homeStoreId === holidayStoreId;
  return false;
}

/**
 * May the viewer see `target`'s hours bank (worked vs. contracted balance)?
 * Everyone sees their OWN bank; ADMIN sees anyone's; MANAGER sees the bank of
 * people homed at their store (same jurisdiction as the roster); EMPLOYEE
 * never sees anyone else's. The target is identified by id + home store so
 * callers pass the roster row, never a client-supplied storeId.
 */
export function canViewHoursBankOf(
  viewer: Principal,
  target: { id: string; homeStoreId: string | null },
): boolean {
  if (viewer.id === target.id) return true;
  if (isAdmin(viewer)) return true;
  if (isManager(viewer)) {
    return target.homeStoreId !== null && viewer.homeStoreId === target.homeStoreId;
  }
  return false;
}

/**
 * Onboarding (Employees screen's "create" surface, distinct from
 * `canManageEmployee`'s edit-existing-row policy). Which roles this user may
 * hand out when creating a brand-new roster row: ADMIN may create anyone,
 * including another ADMIN or HR; HR may only create EMPLOYEE/MANAGER — never
 * ADMIN or HR itself (no self-service privilege escalation). Everyone else
 * gets an empty list, i.e. no onboarding access at all.
 *
 * Single source of truth for both the onboarding form's role picker and the
 * `createEmployee` action's server-side re-check — never trust the client's
 * copy of this list.
 */
export function rolesAssignableBy(user: Principal): Role[] {
  if (isAdmin(user)) return ["EMPLOYEE", "MANAGER", "HR", "ADMIN"];
  if (isHR(user)) return ["EMPLOYEE", "MANAGER"];
  return [];
}

/** May the user reach the onboarding screen at all? */
export function canOnboardEmployees(user: Principal): boolean {
  return rolesAssignableBy(user).length > 0;
}

/**
 * May the user approve/reject a vacation request routed to `storeId` (the
 * requester's home store at submission time)? Same jurisdiction split as
 * `canEditSchedule`/`canManageHolidays`: ADMIN anywhere, MANAGER only their
 * own store, EMPLOYEE/HR never (HR's only vacation-related power is the
 * allowance quota below, not approval).
 */
export function canApproveVacation(user: Principal, storeId: string): boolean {
  if (isAdmin(user)) return true;
  if (isManager(user)) return user.homeStoreId === storeId;
  return false;
}

/**
 * May the user configure employees' annual vacation-day allowance (user
 * decision 2026-07-16)? ADMIN and HR only — global, not store-scoped, same
 * jurisdiction as `rolesAssignableBy`. A MANAGER may approve their store's
 * requests but not change anyone's quota.
 */
export function canManageVacationAllowances(user: Principal): boolean {
  return isAdmin(user) || isHR(user);
}
