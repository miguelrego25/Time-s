"use client";

import { useActionState, useEffect, useRef } from "react";
import { toast } from "sonner";

import { updateStoreSettings, type SettingsState } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { StoreSettings } from "@/lib/types";

interface StoreSettingsFormProps {
  store: StoreSettings;
}

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

/** Keyed by store.id from the caller so switching stores remounts (fresh defaultValues + reset action state). */
export function StoreSettingsForm({ store }: StoreSettingsFormProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<SettingsState | null, FormData>(
    updateStoreSettings,
    null,
  );

  const lastShown = useRef<SettingsState | null>(null);
  useEffect(() => {
    if (!state || state === lastShown.current) return;
    lastShown.current = state;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  return (
    <form action={formAction} className="flex flex-col gap-lg">
      <input type="hidden" name="storeId" value={store.id} />

      <Field
        label={dict.settings.fields.minStaffCapacity.label}
        name="minStaffCapacity"
        defaultValue={store.minStaffCapacity}
        step={0.1}
        min={0}
        help={dict.settings.fields.minStaffCapacity.help}
      />
      <Field
        label={dict.settings.fields.peakStaffCapacity.label}
        name="peakStaffCapacity"
        defaultValue={store.peakStaffCapacity}
        step={0.1}
        min={0}
        help={dict.settings.fields.peakStaffCapacity.help}
      />
      <Field
        label={dict.settings.fields.peakTrafficRatio.label}
        name="peakTrafficRatio"
        defaultValue={store.peakTrafficRatio}
        step={0.1}
        min={1.01}
        help={dict.settings.fields.peakTrafficRatio.help}
      />
      <Field
        label={dict.settings.fields.minShiftMinutes.label}
        name="minShiftMinutes"
        defaultValue={store.minShiftMinutes}
        step={30}
        min={30}
        help={dict.settings.fields.minShiftMinutes.help}
      />

      <label className="flex flex-col gap-1">
        <span className="flex items-center gap-2">
          <input
            type="checkbox"
            name="weatherAdjustmentEnabled"
            defaultChecked={store.weatherAdjustmentEnabled}
            className="h-4 w-4"
          />
          <span className="font-label-md text-label-md font-semibold text-on-surface">
            {dict.settings.fields.weatherAdjustment.label}
          </span>
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant">
          {dict.settings.fields.weatherAdjustment.help}
        </span>
      </label>

      <div className="flex items-center gap-md">
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-transparent bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
        >
          <Icon
            name={isPending ? "progress_activity" : "save"}
            className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
          />
          {isPending ? dict.settings.saving : dict.settings.saveChanges}
        </button>
      </div>
    </form>
  );
}

interface FieldProps {
  label: string;
  name: string;
  defaultValue: number;
  step: number;
  min: number;
  help: string;
}

function Field({ label, name, defaultValue, step, min, help }: FieldProps) {
  return (
    <label className="flex flex-col gap-1">
      <span className="font-label-md text-label-md font-semibold text-on-surface">{label}</span>
      <input
        type="number"
        name={name}
        defaultValue={defaultValue}
        step={step}
        min={min}
        required
        className={fieldClasses}
      />
      <span className="font-label-sm text-label-sm text-on-surface-variant">{help}</span>
    </label>
  );
}
