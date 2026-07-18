"use client";

import { useState } from "react";

import { EmployeeEditorDialog } from "@/components/employees/EmployeeEditorDialog";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type {
  AccentColor,
  RosterEmployee,
  RosterGroup,
  Role,
  StoreOption,
} from "@/lib/types";

const accentTextClasses: Record<AccentColor, string> = {
  primary: "text-primary",
  tertiary: "text-tertiary",
};

/** Small badge for elevated roles; plain employees get no badge (the default). */
const roleBadgeIcon: Partial<Record<Role, string>> = {
  ADMIN: "shield_person",
  MANAGER: "badge",
};

function contractLabel(employee: RosterEmployee, dict: Dictionary): string {
  const kind = dict.employees.contractLabels[employee.contractType];
  return dict.employees.contractBadge(kind, employee.weeklyContractHours);
}

interface RosterRowProps {
  employee: RosterEmployee;
  accent: AccentColor;
  canEdit: boolean;
  onEdit: (employee: RosterEmployee) => void;
}

function RosterRow({ employee, accent, canEdit, onEdit }: RosterRowProps) {
  const dict = useTranslations();
  const badgeIcon = roleBadgeIcon[employee.role];
  const badgeLabel =
    employee.role === "ADMIN" || employee.role === "MANAGER"
      ? dict.employees.roleBadge[employee.role]
      : undefined;
  const content = (
    <>
      <div className="flex items-center gap-md min-w-0">
        <Avatar initials={employee.initials} />
        <div className="flex flex-col min-w-0">
          <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
            {employee.name}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
            {employee.email}
          </span>
        </div>
      </div>
      <div className="flex items-center gap-md flex-shrink-0">
        <div className="hidden sm:flex flex-col items-end">
          <span className="font-label-md text-label-md text-on-surface">
            {contractLabel(employee, dict)}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
            {dict.employees.maxPerDay(employee.maxDailyHours)}
          </span>
        </div>
        {badgeIcon && badgeLabel ? (
          <span className="flex items-center gap-1 px-2 py-1 rounded-md border border-outline-variant/50 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm">
            <Icon name={badgeIcon} className="text-[14px]" />
            {badgeLabel}
          </span>
        ) : (
          <span
            className={`w-2 h-2 rounded-full ${accent === "tertiary" ? "bg-tertiary" : "bg-primary"}`}
          />
        )}
        {canEdit && (
          <Icon
            name="edit"
            className="text-[18px] text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity"
          />
        )}
      </div>
    </>
  );

  const rowClasses =
    "w-full px-md py-sm flex items-center justify-between gap-md border-b border-outline-variant/30 last:border-b-0 transition-colors";

  if (!canEdit) {
    return <div className={`${rowClasses} hover:bg-surface-container-lowest`}>{content}</div>;
  }

  return (
    <button
      type="button"
      onClick={() => onEdit(employee)}
      className={`group text-left ${rowClasses} hover:bg-surface-container-lowest focus-visible:outline-none focus-visible:bg-surface-container-lowest`}
    >
      {content}
    </button>
  );
}

interface EmployeeRosterProps {
  groups: RosterGroup[];
  /** Stores the home-store picker offers (admins can reassign across stores). */
  stores: StoreOption[];
  /** Whether the viewer may open the editor at all (ADMIN, or MANAGER of this store). */
  canEdit: boolean;
  /** ADMIN viewers unlock the role and home-store fields in the editor. */
  viewerIsAdmin: boolean;
  /** The viewer's own user id — the editor locks the role field for their own row. */
  viewerId: string;
}

/** Roster grouped by rank; each row opens an editor when the viewer may edit. */
export function EmployeeRoster({
  groups,
  stores,
  canEdit,
  viewerIsAdmin,
  viewerId,
}: EmployeeRosterProps) {
  const [editing, setEditing] = useState<RosterEmployee | null>(null);

  return (
    <>
      <div className="flex flex-col gap-lg">
        {groups.map((group) => (
          <section
            key={group.id}
            className="rounded-xl border border-outline-variant bg-surface overflow-hidden"
          >
            <header className="h-11 px-md flex items-center justify-between bg-surface-container-low border-b border-outline-variant">
              <span
                className={`font-label-sm text-label-sm font-semibold uppercase ${accentTextClasses[group.accent]}`}
              >
                {group.label}
              </span>
              <span className="font-label-sm text-label-sm text-on-surface-variant">
                {group.employees.length}
              </span>
            </header>
            <div className="flex flex-col">
              {group.employees.map((employee) => (
                <RosterRow
                  key={employee.id}
                  employee={employee}
                  accent={group.accent}
                  canEdit={canEdit}
                  onEdit={setEditing}
                />
              ))}
            </div>
          </section>
        ))}
      </div>

      {editing && (
        <EmployeeEditorDialog
          key={editing.id}
          employee={editing}
          stores={stores}
          canEditRoleAndStore={viewerIsAdmin}
          isSelf={editing.id === viewerId}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}
