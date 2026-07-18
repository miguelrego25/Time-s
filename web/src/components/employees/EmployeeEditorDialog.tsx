"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { updateEmployee } from "@/app/actions";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type {
  ContractType,
  EmployeeRank,
  Role,
  RosterEmployee,
  StoreOption,
} from "@/lib/types";

const ROLE_VALUES: Role[] = ["EMPLOYEE", "MANAGER", "ADMIN", "HR"];
const RANK_VALUES: EmployeeRank[] = ["RANK_1", "RANK_2"];
const CONTRACT_VALUES: ContractType[] = ["FULL_TIME", "PART_TIME"];

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed";

interface EmployeeEditorDialogProps {
  employee: RosterEmployee;
  stores: StoreOption[];
  /** True for ADMIN viewers: unlocks the role and home-store fields. */
  canEditRoleAndStore: boolean;
  /** True when the viewer is editing their own record (locks the role field). */
  isSelf: boolean;
  onClose: () => void;
}

/**
 * Centered modal for editing one roster member. Seeds its fields from the row,
 * submits through the `updateEmployee` action, and closes on success. Role and
 * home store render only for admins; the role field is additionally locked when
 * editing yourself (the server enforces both, this just mirrors the policy).
 */
export function EmployeeEditorDialog({
  employee,
  stores,
  canEditRoleAndStore,
  isSelf,
  onClose,
}: EmployeeEditorDialogProps) {
  const [name, setName] = useState(employee.name);
  const [email, setEmail] = useState(employee.email);
  const [role, setRole] = useState<Role>(employee.role);
  const [rank, setRank] = useState<EmployeeRank>(employee.rank);
  const [contractType, setContractType] = useState<ContractType>(employee.contractType);
  const [weeklyContractHours, setWeeklyContractHours] = useState(String(employee.weeklyContractHours));
  const [maxDailyHours, setMaxDailyHours] = useState(String(employee.maxDailyHours));
  const [homeStoreId, setHomeStoreId] = useState(employee.homeStoreId ?? stores[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const dict = useTranslations();

  // Close on Escape while the dialog is open (unless a save is in flight).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isPending, onClose]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await updateEmployee({
        userId: employee.id,
        name,
        email,
        role,
        rank,
        contractType,
        weeklyContractHours: Number(weeklyContractHours),
        maxDailyHours: Number(maxDailyHours),
        homeStoreId,
      });
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-xl border border-outline-variant bg-surface shadow-[0_16px_48px_-8px_rgba(0,0,0,0.28)] overflow-hidden"
      >
        <header className="flex-none px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center gap-md">
          <Avatar initials={employee.initials} size="sm" />
          <div className="flex flex-col min-w-0">
            <span className="font-title-md text-title-md font-semibold text-on-surface truncate">
              {dict.employees.editor.editTitle(employee.name)}
            </span>
            <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
              {employee.email}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label={dict.employees.editor.closeAria}
            className="ml-auto text-on-surface-variant hover:text-on-surface transition-colors rounded-full p-1 disabled:opacity-50"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-md">
          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.employees.editor.fields.name}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
              className={fieldClasses}
            />
          </label>

          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.employees.editor.fields.email}
            </span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={200}
              className={fieldClasses}
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.employees.editor.fields.rank}
              </span>
              <select
                value={rank}
                onChange={(e) => setRank(e.target.value as EmployeeRank)}
                className={fieldClasses}
              >
                {RANK_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {dict.employees.editor.rankOptions[value]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.employees.editor.fields.contract}
              </span>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value as ContractType)}
                className={fieldClasses}
              >
                {CONTRACT_VALUES.map((value) => (
                  <option key={value} value={value}>
                    {dict.employees.editor.contractOptions[value]}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.employees.editor.fields.weeklyHours}
              </span>
              <input
                type="number"
                value={weeklyContractHours}
                onChange={(e) => setWeeklyContractHours(e.target.value)}
                required
                min={1}
                max={80}
                step={1}
                className={fieldClasses}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.employees.editor.fields.maxHoursPerDay}
              </span>
              <input
                type="number"
                value={maxDailyHours}
                onChange={(e) => setMaxDailyHours(e.target.value)}
                required
                min={1}
                max={24}
                step={1}
                className={fieldClasses}
              />
            </label>
          </div>

          {canEditRoleAndStore && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-md pt-2 border-t border-outline-variant/50">
              <label className="flex flex-col gap-1">
                <span className="font-label-md text-label-md font-semibold text-on-surface">
                  {dict.employees.editor.fields.role}
                </span>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value as Role)}
                  disabled={isSelf}
                  className={fieldClasses}
                >
                  {ROLE_VALUES.map((value) => (
                    <option key={value} value={value}>
                      {dict.employees.editor.roleOptions[value]}
                    </option>
                  ))}
                </select>
                {isSelf && (
                  <span className="font-label-sm text-label-sm text-on-surface-variant">
                    {dict.employees.editor.cantChangeOwnRole}
                  </span>
                )}
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label-md text-label-md font-semibold text-on-surface">
                  {dict.employees.editor.fields.homeStore}
                </span>
                <select
                  value={homeStoreId}
                  onChange={(e) => setHomeStoreId(e.target.value)}
                  className={fieldClasses}
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {error && <span className="font-label-sm text-label-sm text-error">{error}</span>}
        </div>

        <footer className="flex-none px-4 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-sm">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-3 py-1.5 rounded-lg font-label-md text-label-md text-on-surface-variant hover:bg-on-surface/5 transition-colors disabled:opacity-60"
          >
            {dict.employees.editor.cancel}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-sm px-4 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
          >
            <Icon
              name={isPending ? "progress_activity" : "save"}
              className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
            />
            {isPending ? dict.employees.editor.saving : dict.employees.editor.saveChanges}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
