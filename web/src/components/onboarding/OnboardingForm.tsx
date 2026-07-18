"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";

import { createEmployee } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { ContractType, EmployeeRank, Role, StoreOption } from "@/lib/types";

const RANK_VALUES: EmployeeRank[] = ["RANK_1", "RANK_2"];
const CONTRACT_VALUES: ContractType[] = ["FULL_TIME", "PART_TIME"];

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed";

interface OnboardingFormProps {
  stores: StoreOption[];
  /** Which roles this viewer may hand out (lib/authz.ts::rolesAssignableBy). */
  assignableRoles: Role[];
}

/**
 * Create-a-new-person form for the Onboarding screen. Only creates the
 * pre-provisioned roster row (no Clerk invite) — the new hire links
 * automatically by email on first sign-in, same as every other seeded
 * employee (lib/auth.ts). Home store is only asked for EMPLOYEE/MANAGER
 * (schedulable staff); ADMIN/HR are global roles with no store.
 */
export function OnboardingForm({ stores, assignableRoles }: OnboardingFormProps) {
  const dict = useTranslations();
  const defaultRole = assignableRoles[0] ?? "EMPLOYEE";

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(defaultRole);
  const [rank, setRank] = useState<EmployeeRank>("RANK_2");
  const [contractType, setContractType] = useState<ContractType>("FULL_TIME");
  const [weeklyContractHours, setWeeklyContractHours] = useState("40");
  const [maxDailyHours, setMaxDailyHours] = useState("8");
  const [homeStoreId, setHomeStoreId] = useState(stores[0]?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const needsHomeStore = role === "EMPLOYEE" || role === "MANAGER";

  function resetForm() {
    setName("");
    setEmail("");
    setRole(defaultRole);
    setRank("RANK_2");
    setContractType("FULL_TIME");
    setWeeklyContractHours("40");
    setMaxDailyHours("8");
    setHomeStoreId(stores[0]?.id ?? "");
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = await createEmployee({
        name,
        email,
        role,
        rank,
        contractType,
        weeklyContractHours: Number(weeklyContractHours),
        maxDailyHours: Number(maxDailyHours),
        homeStoreId: needsHomeStore ? homeStoreId : null,
      });
      if (result.ok) {
        toast.success(result.message);
        resetForm();
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-md rounded-xl border border-outline-variant bg-surface p-4"
    >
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
          disabled={isPending}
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
          disabled={isPending}
          className={fieldClasses}
        />
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-md">
        <label className="flex flex-col gap-1">
          <span className="font-label-md text-label-md font-semibold text-on-surface">
            {dict.employees.editor.fields.role}
          </span>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as Role)}
            disabled={isPending}
            className={fieldClasses}
          >
            {assignableRoles.map((value) => (
              <option key={value} value={value}>
                {dict.employees.editor.roleOptions[value]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="font-label-md text-label-md font-semibold text-on-surface">
            {dict.employees.editor.fields.rank}
          </span>
          <select
            value={rank}
            onChange={(e) => setRank(e.target.value as EmployeeRank)}
            disabled={isPending}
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
            disabled={isPending}
            className={fieldClasses}
          >
            {CONTRACT_VALUES.map((value) => (
              <option key={value} value={value}>
                {dict.employees.editor.contractOptions[value]}
              </option>
            ))}
          </select>
        </label>

        {needsHomeStore && (
          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.employees.editor.fields.homeStore}
            </span>
            <select
              value={homeStoreId}
              onChange={(e) => setHomeStoreId(e.target.value)}
              required
              disabled={isPending}
              className={fieldClasses}
            >
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
        )}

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
            disabled={isPending}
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
            disabled={isPending}
            className={fieldClasses}
          />
        </label>
      </div>

      {error && <span className="font-label-sm text-label-sm text-error">{error}</span>}

      <div className="flex items-center justify-end pt-2 border-t border-outline-variant/50">
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center gap-sm px-4 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
        >
          <Icon
            name={isPending ? "progress_activity" : "person_add"}
            className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
          />
          {isPending ? dict.onboarding.submitting : dict.onboarding.submit}
        </button>
      </div>
    </form>
  );
}
