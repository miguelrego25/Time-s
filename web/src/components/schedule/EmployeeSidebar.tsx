import { EmployeeRow } from "./EmployeeRow";
import { Icon } from "@/components/ui/Icon";
import type { AccentColor, EmployeeGroup } from "@/lib/types";

interface EmployeeSidebarProps {
  groups: EmployeeGroup[];
  /** Number of unassigned gap slots (§6.4); renders the amber footer row. */
  unassignedCount?: number;
}

const accentTextClasses: Record<AccentColor, string> = {
  primary: "text-primary",
  tertiary: "text-tertiary",
};

export function EmployeeSidebar({ groups, unassignedCount = 0 }: EmployeeSidebarProps) {
  return (
    <div className="w-64 flex-shrink-0 border-r border-outline-variant bg-surface flex flex-col overflow-y-auto">
      <div className="h-12 border-b border-outline-variant flex items-center px-md bg-surface-container-lowest sticky top-0 z-20 shadow-[0_1px_2px_-1px_rgba(0,0,0,0.05)]">
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          TEAM MEMBERS
        </span>
      </div>
      <div className="flex flex-col">
        {groups.map((group, groupIndex) => (
          <div key={group.id}>
            <div
              className={`h-9 px-md flex items-center bg-surface-container-low border-b border-outline-variant/50 sticky top-12 z-10 ${groupIndex > 0 ? "mt-2" : ""}`}
            >
              <span
                className={`font-label-sm text-label-sm uppercase ${accentTextClasses[group.accent]}`}
              >
                {group.label}
              </span>
            </div>
            {group.employees.map((employee) => (
              <EmployeeRow
                key={employee.id}
                employee={employee}
                accent={group.accent}
              />
            ))}
          </div>
        ))}
        {/* Mirrors the grid's "Unassigned" row so both stay pixel-aligned. */}
        {unassignedCount > 0 && (
          <div>
            <div className="h-9 px-md flex items-center bg-surface-container-low border-b border-outline-variant/50 sticky top-12 z-10 mt-2">
              <span className="font-label-sm text-label-sm uppercase text-warning">
                Unassigned
              </span>
            </div>
            <div className="px-md py-sm border-b border-outline-variant/30 flex items-center gap-sm h-20">
              <div className="w-10 h-10 rounded-full bg-warning-container flex items-center justify-center">
                <Icon name="person_alert" className="text-[20px] text-on-warning-container" />
              </div>
              <div className="flex flex-col">
                <span className="font-label-md text-label-md font-semibold text-on-surface">
                  {unassignedCount} open slot{unassignedCount === 1 ? "" : "s"}
                </span>
                <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
                  Needs manual assignment
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
