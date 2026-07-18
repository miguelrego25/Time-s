"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";

import { createHoliday, deleteHoliday, syncNationalHolidays, type MutationResult } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { HolidayListItem } from "@/lib/holidays-data";

interface HolidaysPanelProps {
  storeId: string;
  holidays: HolidayListItem[];
  /** Whether this user may add/remove a holiday that applies to every store (ADMIN only). */
  canManageGlobal: boolean;
}

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

export function HolidaysPanel({ storeId, holidays, canManageGlobal }: HolidaysPanelProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<MutationResult | null, FormData>(
    createHoliday,
    null,
  );

  const lastShown = useRef<MutationResult | null>(null);
  useEffect(() => {
    if (!state || state === lastShown.current) return;
    lastShown.current = state;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <section className="flex flex-col gap-lg">
      <div>
        <h3 className="font-title-md text-title-md font-semibold text-on-surface">
          {dict.holidays.heading}
        </h3>
        <p className="font-body-md text-body-md text-on-surface-variant mt-1">
          {dict.holidays.description}
        </p>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-start gap-md">
        <form action={formAction} className="flex flex-col gap-md max-w-xl flex-1">
          <input type="hidden" name="storeId" value={storeId} />
          {!canManageGlobal && <input type="hidden" name="scope" value="store" />}

          <div className="flex flex-col sm:flex-row gap-md">
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.holidays.fields.name}
              </span>
              <input
                type="text"
                name="name"
                required
                maxLength={120}
                placeholder={dict.holidays.fields.namePlaceholder}
                className={fieldClasses}
              />
            </label>
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.holidays.fields.date}
              </span>
              <input type="date" name="date" required className={fieldClasses} />
            </label>
          </div>

          <div className="flex flex-col sm:flex-row gap-md sm:items-center">
            <label className="flex items-center gap-2">
              <input type="checkbox" name="recurring" className="h-4 w-4" />
              <span className="font-body-md text-body-md text-on-surface">
                {dict.holidays.fields.repeatsYearly}
              </span>
            </label>

            {canManageGlobal && (
              <label className="flex flex-col gap-1 flex-1">
                <span className="font-label-md text-label-md font-semibold text-on-surface">
                  {dict.holidays.fields.appliesTo}
                </span>
                <select name="scope" defaultValue="store" className={fieldClasses}>
                  <option value="store">{dict.holidays.fields.storeOnly}</option>
                  <option value="global">{dict.holidays.fields.allStores}</option>
                </select>
              </label>
            )}
          </div>

          <div>
            <button
              type="submit"
              disabled={isPending}
              className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-transparent bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
            >
              <Icon
                name={isPending ? "progress_activity" : "add"}
                className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
              />
              {isPending ? dict.holidays.adding : dict.holidays.addHoliday}
            </button>
          </div>
        </form>

        {canManageGlobal && <SyncNationalHolidaysButton dict={dict} />}
      </div>

      {holidays.length === 0 ? (
        <p className="font-body-md text-body-md text-on-surface-variant">
          {dict.holidays.emptyState}
        </p>
      ) : (
        <ul className="flex flex-col gap-sm max-w-xl">
          {holidays.map((h) => (
            <HolidayRow key={h.id} holiday={h} canManage={canManageGlobal || !h.isGlobal} dict={dict} />
          ))}
        </ul>
      )}
    </section>
  );
}

/** ADMIN-only: imports Portugal's current-year national holidays as global rows. */
function SyncNationalHolidaysButton({ dict }: { dict: Dictionary }) {
  const [isPending, startTransition] = useTransition();

  const onSync = () => {
    startTransition(async () => {
      const result = await syncNationalHolidays();
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  return (
    <button
      type="button"
      onClick={onSync}
      disabled={isPending}
      className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-outline-variant bg-surface text-on-surface font-label-md text-label-md font-semibold hover:bg-surface-variant transition-colors disabled:opacity-60 disabled:pointer-events-none shrink-0"
    >
      <Icon
        name={isPending ? "progress_activity" : "sync"}
        className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
      />
      {isPending ? dict.holidays.syncing : dict.holidays.syncButton}
    </button>
  );
}

function HolidayRow({
  holiday,
  canManage,
  dict,
}: {
  holiday: HolidayListItem;
  canManage: boolean;
  dict: Dictionary;
}) {
  const [isPending, startTransition] = useTransition();

  const onDelete = () => {
    startTransition(async () => {
      const result = await deleteHoliday({ id: holiday.id });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  return (
    <li className="flex items-center justify-between gap-md bg-surface border border-outline-variant rounded-lg px-4 py-3">
      <span className="font-label-md text-label-md font-semibold text-on-surface">
        {holiday.name}
        <span className="font-normal text-on-surface-variant">
          {" "}
          · {holiday.date}
          {holiday.recurring ? dict.holidays.yearlyConnector : ""}
          {holiday.isGlobal ? dict.holidays.allStoresConnector : ""}
        </span>
      </span>
      {canManage && (
        <button
          type="button"
          onClick={onDelete}
          disabled={isPending}
          aria-label={dict.holidays.removeAria}
          className="text-on-surface-variant hover:text-error transition-colors rounded-full p-1 disabled:opacity-50"
        >
          <Icon
            name={isPending ? "progress_activity" : "delete"}
            className={`text-[18px] ${isPending ? "animate-spin" : ""}`}
          />
        </button>
      )}
    </li>
  );
}
