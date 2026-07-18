"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { setMyHomeStoreForVacation } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { VacationRequestList } from "@/components/vacation/VacationRequestForm";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { StoreOption } from "@/lib/types";
import type { MyVacationRequest } from "@/lib/vacation-data";

interface NoStoreNoticeProps {
  stores: StoreOption[];
  requests: MyVacationRequest[];
}

/**
 * Shown instead of the request form when the signed-in user has no home
 * store (user decision 2026-07-16): explains why (approval routes to the
 * store's manager) and lets them pick one inline. Narrowly scoped on the
 * action side — see setMyHomeStoreForVacation in app/actions.ts.
 */
export function NoStoreNotice({ stores, requests }: NoStoreNoticeProps) {
  const dict = useTranslations();
  const [storeId, setStoreId] = useState(stores[0]?.id ?? "");
  const [isPending, startTransition] = useTransition();

  const onConfirm = () => {
    if (!storeId) return;
    startTransition(async () => {
      const result = await setMyHomeStoreForVacation({ storeId });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  return (
    <div className="flex flex-col gap-xl">
      <div className="flex flex-col gap-md max-w-xl bg-tertiary-container/10 border border-tertiary-container rounded-lg px-4 py-3">
        <div className="flex items-start gap-sm">
          <Icon name="warning" className="text-[20px] text-tertiary shrink-0 mt-0.5" />
          <div className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.vacation.noStore.heading}
            </span>
            <span className="font-body-md text-body-md text-on-surface-variant">
              {dict.vacation.noStore.body}
            </span>
          </div>
        </div>
        {stores.length > 0 && (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-md">
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.vacation.noStore.pickLabel}
              </span>
              <select
                value={storeId}
                onChange={(e) => setStoreId(e.target.value)}
                className="w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none"
              >
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={onConfirm}
              disabled={isPending || !storeId}
              className="flex items-center justify-center gap-sm px-4 py-2 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60 disabled:pointer-events-none"
            >
              <Icon
                name={isPending ? "progress_activity" : "check"}
                className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
              />
              {isPending ? dict.vacation.noStore.confirming : dict.vacation.noStore.confirm}
            </button>
          </div>
        )}
      </div>

      <VacationRequestList requests={requests} />
    </div>
  );
}
