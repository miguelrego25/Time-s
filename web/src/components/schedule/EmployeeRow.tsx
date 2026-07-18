import { Avatar } from "@/components/ui/Avatar";
import { getT } from "@/lib/i18n/server";
import type { AccentColor, Employee } from "@/lib/types";

interface EmployeeRowProps {
  employee: Employee;
  accent: AccentColor;
}

const accentBarClasses: Record<AccentColor, string> = {
  primary: "bg-primary",
  tertiary: "bg-tertiary",
};

export async function EmployeeRow({ employee, accent }: EmployeeRowProps) {
  const { dict } = await getT();
  const isOvertime = employee.assignedHours > employee.contractedHours;
  const percent = Math.min(
    (employee.assignedHours / employee.contractedHours) * 100,
    100,
  );

  return (
    <div className="px-md py-sm border-b border-outline-variant/30 flex items-center justify-between h-20 hover:bg-surface-container-lowest transition-colors">
      <div className="flex items-center gap-sm">
        <Avatar initials={employee.initials} online={employee.isOnline} />
        <div className="flex flex-col">
          <span className="font-label-md text-label-md font-semibold text-on-surface">
            {employee.name}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
            {employee.role}
          </span>
        </div>
      </div>
      <div className="flex flex-col items-end">
        <span
          className={`font-label-sm text-label-sm ${isOvertime ? "text-error" : "text-on-surface"}`}
        >
          {dict.schedule.hoursSummary(employee.assignedHours, employee.contractedHours)}
        </span>
        <div className="w-12 h-1.5 bg-surface-variant rounded-full mt-1 overflow-hidden">
          <div
            className={`h-full rounded-full ${isOvertime ? "bg-error" : accentBarClasses[accent]}`}
            style={{ width: `${percent}%` }}
          ></div>
        </div>
      </div>
    </div>
  );
}
