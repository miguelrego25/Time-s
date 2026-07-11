import { ShiftCard } from "./ShiftCard";
import { ConflictIndicator } from "./ConflictIndicator";
import { EmptySlotButton } from "./EmptySlotButton";
import type { EmployeeGroup, ScheduleDay, Shift } from "@/lib/types";

interface ScheduleGridProps {
  days: ScheduleDay[];
  groups: EmployeeGroup[];
  shifts: Shift[];
  /** Gap shifts (§6.4) rendered in a dedicated "Unassigned" row. */
  unassignedShifts?: Shift[];
}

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

/** Shifts for one employee-row cell; a split day (§6.2) stacks two cards. */
function ShiftCell({ shifts }: { shifts: Shift[] }) {
  if (shifts.length === 0) {
    return <EmptySlotButton />;
  }
  const compact = shifts.length > 1;
  return (
    <div className="w-full h-full flex flex-col gap-1">
      {shifts.map((shift) => (
        <div key={shift.id} className="relative flex-1 min-h-0">
          {shift.conflict && <ConflictIndicator conflict={shift.conflict} />}
          <ShiftCard shift={shift} compact={compact} />
        </div>
      ))}
    </div>
  );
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

export function ScheduleGrid({
  days,
  groups,
  shifts,
  unassignedShifts = [],
}: ScheduleGridProps) {
  const shiftsByCell = groupByCell(shifts);
  const unassignedByDay = groupByCell(unassignedShifts);

  return (
    <div className="flex-grow overflow-x-auto overflow-y-auto bg-surface-bright relative">
      {/* Days header */}
      <div className="flex sticky top-0 z-20 bg-surface-container-lowest border-b border-outline-variant min-w-max shadow-[0_1px_2px_-1px_rgba(0,0,0,0.05)]">
        {days.map((day) => (
          <div key={day.label} className={dayHeaderClasses(day)}>
            <span
              className={`font-label-sm text-label-sm ${
                day.isToday
                  ? "font-bold text-primary"
                  : "text-on-surface-variant"
              }`}
            >
              {day.label}
              {day.isToday ? " (Today)" : ""}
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
                  <div
                    key={day.label}
                    className="w-48 p-2 flex items-center justify-center group relative"
                  >
                    <ShiftCell
                      shifts={shiftsByCell.get(`${employee.id}:${dayIndex}`) ?? []}
                    />
                  </div>
                ))}
              </div>
            ))}
          </div>
        ))}
        {/* Unassigned gap slots (§6.4) awaiting manual resolution */}
        {unassignedShifts.length > 0 && (
          <div>
            <div className="h-9 w-full mt-2"></div>
            <div className="flex h-20 border-b border-outline-variant/10 relative z-10">
              {days.map((day, dayIndex) => {
                const gaps = unassignedByDay.get(`unassigned:${dayIndex}`) ?? [];
                return (
                  <div
                    key={day.label}
                    className="w-48 p-2 flex items-center justify-center relative"
                  >
                    {gaps.length > 0 && <ShiftCell shifts={gaps} />}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
