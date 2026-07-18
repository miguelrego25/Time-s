"use client";

import { useMemo, useOptimistic, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConflictIndicator } from "./ConflictIndicator";
import { ShiftCard } from "./ShiftCard";
import {
  ROLE_OPTIONS,
  ShiftEditorPopover,
  type RoleLabel,
  type ShiftEditorValues,
} from "./ShiftEditorPopover";
import { createShift, deleteShift, updateShift } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { BLOCK_MINUTES, formatMinutesRange } from "@/lib/dates";
import { useLocale, useTranslations } from "@/lib/i18n/I18nProvider";
import type { AccentColor, EmployeeGroup, ScheduleDay, Shift } from "@/lib/types";

interface ScheduleGridProps {
  days: ScheduleDay[];
  groups: EmployeeGroup[];
  shifts: Shift[];
  storeId: string;
  weekParam: string;
  /** False for a PUBLISHED week: cards are read-only, cells aren't clickable. */
  editable?: boolean;
}

/** A new shift defaults to a 7:00 AM – 3:00 PM opening (§4.1). */
const DEFAULT_START_MINUTES = 7 * 60;
const DEFAULT_END_MINUTES = 15 * 60;
const DEFAULT_ROLE: RoleLabel = "Opening";

/** Which cell/card the editor is open against, and where it's anchored. */
type Editing =
  | { kind: "edit"; shift: Shift; anchorEl: HTMLElement }
  | { kind: "create"; employeeId: string; dayIndex: number; anchorEl: HTMLElement };

type OptimisticAction =
  | { kind: "create"; shift: Shift }
  | { kind: "update"; shiftId: string; patch: Partial<Shift> }
  | { kind: "delete"; shiftId: string };

function dayHeaderClasses(day: ScheduleDay): string {
  return `w-48 flex-shrink-0 h-12 border-r border-outline-variant/50 flex flex-col justify-center items-center ${
    day.isWeekend ? "bg-surface-container-low/50" : ""
  }`;
}

function dayColumnClasses(day: ScheduleDay): string {
  if (day.isToday) return "w-48 border-r border-outline-variant/40 h-full bg-primary/5";
  if (day.isWeekend)
    return "w-48 border-r border-outline-variant/20 h-full bg-surface-container-low/20";
  return "w-48 border-r border-outline-variant/20 h-full";
}

/** Groups shifts by `${employeeId}:${dayIndex}`, preserving input order. */
function groupByCell(shifts: Shift[]): Map<string, Shift[]> {
  const byCell = new Map<string, Shift[]>();
  for (const shift of shifts) {
    const key = `${shift.employeeId}:${shift.dayIndex}`;
    const list = byCell.get(key) ?? [];
    list.push(shift);
    byCell.set(key, list);
  }
  return byCell;
}

/** Keeps a shift's stored label as the editor's role when it's a known one. */
function roleFromLabel(label: string): RoleLabel {
  return (ROLE_OPTIONS as readonly string[]).includes(label) ? (label as RoleLabel) : DEFAULT_ROLE;
}

export function ScheduleGrid({
  days,
  groups,
  shifts,
  storeId,
  weekParam,
  editable = true,
}: ScheduleGridProps) {
  const [state, applyOptimistic] = useOptimistic<Shift[], OptimisticAction>(
    shifts,
    (prev, action) => {
      switch (action.kind) {
        case "create":
          return [...prev, action.shift];
        case "update":
          return prev.map((s) => (s.id === action.shiftId ? { ...s, ...action.patch } : s));
        case "delete":
          return prev.filter((s) => s.id !== action.shiftId);
      }
    },
  );

  const [editing, setEditing] = useState<Editing | null>(null);
  const [isPending, startTransition] = useTransition();
  const dict = useTranslations();
  const locale = useLocale();

  // Employee → category accent, so an optimistic new card gets the right tone.
  const accentByEmployee = useMemo(() => {
    const map = new Map<string, AccentColor>();
    for (const group of groups) {
      for (const employee of group.employees) map.set(employee.id, group.accent);
    }
    return map;
  }, [groups]);

  function submitEditor(values: ShiftEditorValues) {
    if (!editing) return;
    const startBlock = Math.floor(values.startMinutes / BLOCK_MINUTES);
    const endBlock = Math.ceil(values.endMinutes / BLOCK_MINUTES);
    const timeRange = formatMinutesRange(values.startMinutes, values.endMinutes, locale);

    if (editing.kind === "create") {
      const { employeeId, dayIndex } = editing;
      const optimisticShift: Shift = {
        id: `temp:${crypto.randomUUID()}`,
        employeeId,
        dayIndex,
        startBlock,
        endBlock,
        timeRange,
        label: values.role,
        tone: accentByEmployee.get(employeeId) ?? "primary",
      };
      setEditing(null);
      startTransition(async () => {
        applyOptimistic({ kind: "create", shift: optimisticShift });
        const res = await createShift({
          storeId,
          week: weekParam,
          userId: employeeId,
          dayIndex,
          startMinutes: values.startMinutes,
          endMinutes: values.endMinutes,
          role: values.role,
        });
        if (res.ok) toast.success(res.message);
        else toast.error(res.message);
      });
      return;
    }

    const { shift } = editing;
    setEditing(null);
    startTransition(async () => {
      applyOptimistic({
        kind: "update",
        shiftId: shift.id,
        patch: { startBlock, endBlock, timeRange, label: values.role },
      });
      const res = await updateShift({
        shiftId: shift.id,
        storeId,
        week: weekParam,
        startMinutes: values.startMinutes,
        endMinutes: values.endMinutes,
        role: values.role,
      });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  }

  function deleteEditing() {
    if (editing?.kind !== "edit") return;
    const { shift } = editing;
    setEditing(null);
    startTransition(async () => {
      applyOptimistic({ kind: "delete", shiftId: shift.id });
      const res = await deleteShift({ shiftId: shift.id, storeId, week: weekParam });
      if (res.ok) toast.success(res.message);
      else toast.error(res.message);
    });
  }

  const shiftsByCell = groupByCell(state);

  return (
    <>
      <div className="flex-grow overflow-x-auto overflow-y-auto bg-surface-bright relative">
        {/* Days header */}
        <div className="flex sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant min-w-max shadow-[0_1px_2px_-1px_rgba(0,0,0,0.05)]">
          {days.map((day) => (
            <div key={day.label} className={dayHeaderClasses(day)}>
              <span
                className={`font-label-sm text-label-sm ${
                  day.isToday ? "font-bold text-primary" : "text-on-surface-variant"
                }`}
              >
                {day.label}
                {day.isToday ? dict.schedule.todaySuffix : ""}
              </span>
            </div>
          ))}
        </div>
        {/* Grid body */}
        <div className="min-w-max relative pb-xl">
          {/* Background column tints */}
          <div className="absolute inset-0 flex pointer-events-none z-0">
            {days.map((day) => (
              <div key={day.label} className={dayColumnClasses(day)}></div>
            ))}
          </div>
          {groups.map((group, groupIndex) => (
            <div key={group.id}>
              {/* Spacer aligned with the category header in the employee sidebar */}
              <div className={`h-9 w-full ${groupIndex > 0 ? "mt-2" : ""}`}></div>
              {group.employees.map((employee) => (
                <div
                  key={employee.id}
                  className="flex h-20 border-b border-outline-variant/10 relative z-10"
                >
                  {days.map((day, dayIndex) => (
                    <EmployeeCell
                      key={day.label}
                      employeeId={employee.id}
                      dayIndex={dayIndex}
                      shifts={shiftsByCell.get(`${employee.id}:${dayIndex}`) ?? []}
                      editable={editable}
                      onCreate={(employeeId, index, anchorEl) =>
                        setEditing({ kind: "create", employeeId, dayIndex: index, anchorEl })
                      }
                      onEdit={(shift, anchorEl) => setEditing({ kind: "edit", shift, anchorEl })}
                    />
                  ))}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {editing && (
        <ShiftEditorPopover
          anchorEl={editing.anchorEl}
          mode={editing.kind}
          initial={
            editing.kind === "create"
              ? {
                  startMinutes: DEFAULT_START_MINUTES,
                  endMinutes: DEFAULT_END_MINUTES,
                  role: DEFAULT_ROLE,
                }
              : {
                  startMinutes: editing.shift.startBlock * BLOCK_MINUTES,
                  endMinutes: editing.shift.endBlock * BLOCK_MINUTES,
                  role: roleFromLabel(editing.shift.label),
                }
          }
          pending={isPending}
          onSubmit={submitEditor}
          onDelete={editing.kind === "edit" ? deleteEditing : undefined}
          onClose={() => setEditing(null)}
        />
      )}

      {/* Loading state: a subtle saving pill while a mutation is in flight.
          Outcome feedback (success/error) is delivered as a toast. */}
      {isPending && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-sm rounded-full border border-outline-variant bg-surface px-3 py-1.5 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.12)]">
          <Icon name="progress_activity" className="text-[16px] animate-spin text-primary" />
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            {dict.schedule.savingPill}
          </span>
        </div>
      )}
    </>
  );
}

interface EmployeeCellProps {
  employeeId: string;
  dayIndex: number;
  shifts: Shift[];
  editable: boolean;
  onCreate: (employeeId: string, dayIndex: number, anchorEl: HTMLElement) => void;
  onEdit: (shift: Shift, anchorEl: HTMLElement) => void;
}

/**
 * One employee×day cell. Empty and editable → a click-to-create target with a
 * subtle hover tint and the dashed "+" affordance. Occupied → clickable shift
 * cards (a split day, §6.2, stacks two). Read-only weeks render everything
 * static.
 */
function EmployeeCell({
  employeeId,
  dayIndex,
  shifts,
  editable,
  onCreate,
  onEdit,
}: EmployeeCellProps) {
  const dict = useTranslations();
  if (shifts.length === 0) {
    if (!editable) return <div className="w-48 p-2" />;
    return (
      <button
        type="button"
        aria-label={dict.schedule.addShiftAria}
        onClick={(e) => onCreate(employeeId, dayIndex, e.currentTarget)}
        className="w-48 p-2 flex items-center justify-center group relative transition-colors hover:bg-on-surface/5 cursor-pointer"
      >
        <span className="w-8 h-8 rounded-full border border-dashed border-outline-variant flex items-center justify-center text-outline-variant group-hover:text-primary group-hover:border-primary transition-colors opacity-0 group-hover:opacity-100">
          <Icon name="add" className="text-[18px]" />
        </span>
      </button>
    );
  }

  const compact = shifts.length > 1;
  return (
    <div className="w-48 p-2 flex items-center justify-center relative">
      <div className="w-full h-full flex flex-col gap-1">
        {shifts.map((shift) => (
          <ClickableShiftCard
            key={shift.id}
            shift={shift}
            compact={compact}
            editable={editable}
            onEdit={onEdit}
          />
        ))}
      </div>
    </div>
  );
}

interface ClickableShiftCardProps {
  shift: Shift;
  compact: boolean;
  editable: boolean;
  onEdit: (shift: Shift, anchorEl: HTMLElement) => void;
}

/**
 * An assigned shift card. Visually identical to before (time + role); it is now
 * a static trigger that opens the editor popover instead of a drag handle.
 */
function ClickableShiftCard({ shift, compact, editable, onEdit }: ClickableShiftCardProps) {
  if (!editable) {
    return (
      <div className="relative flex-1 min-h-0">
        {shift.conflict && <ConflictIndicator conflict={shift.conflict} />}
        <ShiftCard shift={shift} compact={compact} />
      </div>
    );
  }
  return (
    <button
      type="button"
      onClick={(e) => onEdit(shift, e.currentTarget)}
      className="relative flex-1 min-h-0 w-full block text-left"
    >
      {shift.conflict && <ConflictIndicator conflict={shift.conflict} />}
      <ShiftCard shift={shift} compact={compact} />
    </button>
  );
}
