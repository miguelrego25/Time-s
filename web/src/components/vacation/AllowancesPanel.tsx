"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { updateVacationAllowance } from "@/app/actions";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { VacationAllowanceRow } from "@/lib/vacation-data";

/** HR/Admin screen (user decision 2026-07-16): per-employee annual quota. */
export function AllowancesPanel({ year, rows }: { year: number; rows: VacationAllowanceRow[] }) {
  const dict = useTranslations();

  return (
    <div>
      <div className="flex items-center gap-sm mb-1">
        <h3 className="font-title-md text-title-md font-semibold text-on-surface">
          {dict.vacation.allowances.heading}
        </h3>
        <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50">
          {year}
        </span>
      </div>
      <p className="font-body-md text-body-md text-on-surface-variant mb-md max-w-xl">
        {dict.vacation.allowances.intro}
      </p>
      <ul className="flex flex-col gap-sm">
        {rows.map((row) => (
          <AllowanceRow key={row.userId} row={row} />
        ))}
      </ul>
    </div>
  );
}

function AllowanceRow({ row }: { row: VacationAllowanceRow }) {
  const dict = useTranslations();
  const [value, setValue] = useState(String(row.vacationDaysPerYear));
  const [isPending, startTransition] = useTransition();
  const dirty = value !== "" && Number(value) !== row.vacationDaysPerYear;

  const onSave = () => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;
    startTransition(async () => {
      const result = await updateVacationAllowance({
        userId: row.userId,
        vacationDaysPerYear: parsed,
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  return (
    <li className="flex flex-wrap items-center gap-md bg-surface border border-outline-variant rounded-lg px-4 py-3">
      <Avatar initials={row.initials} size="sm" />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
          {row.name}
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
          {row.storeName ?? dict.vacation.allowances.noStore}
        </span>
      </div>
      <div className="flex items-center gap-md">
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          {dict.vacation.allowances.usedColumn}: {row.usedDays}
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          {dict.vacation.allowances.remainingColumn}: {row.remainingDays}
        </span>
      </div>
      <label className="flex items-center gap-1">
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          {dict.vacation.allowances.daysColumn}
        </span>
        <input
          type="number"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          min={0}
          max={60}
          step={1}
          disabled={isPending}
          className="w-16 bg-surface border border-outline-variant rounded-lg px-2 py-1 text-on-surface font-body-md text-body-md text-right focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-60"
        />
      </label>
      <button
        type="button"
        onClick={onSave}
        disabled={isPending || !dirty}
        className="flex items-center gap-sm px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:pointer-events-none"
      >
        <Icon
          name={isPending ? "progress_activity" : "save"}
          className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
        />
        {isPending ? dict.vacation.allowances.saving : dict.vacation.allowances.save}
      </button>
    </li>
  );
}
