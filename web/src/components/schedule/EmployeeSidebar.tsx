import { EmployeeRow } from "./EmployeeRow";
import { getT } from "@/lib/i18n/server";
import type { AccentColor, EmployeeGroup } from "@/lib/types";

interface EmployeeSidebarProps {
  groups: EmployeeGroup[];
}

const accentTextClasses: Record<AccentColor, string> = {
  primary: "text-primary",
  tertiary: "text-tertiary",
};

export async function EmployeeSidebar({ groups }: EmployeeSidebarProps) {
  const { dict } = await getT();
  return (
    <div className="w-64 flex-shrink-0 border-r border-outline-variant bg-surface flex flex-col overflow-y-auto">
      <div className="h-12 border-b border-outline-variant flex items-center px-md bg-surface-container-lowest sticky top-0 z-20 shadow-[0_1px_2px_-1px_rgba(0,0,0,0.05)]">
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          {dict.schedule.teamMembers}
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
      </div>
    </div>
  );
}
