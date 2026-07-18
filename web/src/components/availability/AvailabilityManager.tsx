"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";

import {
  deleteAvailabilityConstraint,
  submitAvailabilityConstraint,
  type MutationResult,
} from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { MyConstraint } from "@/lib/availability-data";

const TYPE_VALUES = ["VACATION", "SICK_LEAVE", "APPOINTMENT", "CONTRACTUAL", "OTHER"] as const;

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

interface AvailabilityManagerProps {
  constraints: MyConstraint[];
}

export function AvailabilityManager({ constraints }: AvailabilityManagerProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<MutationResult | null, FormData>(
    submitAvailabilityConstraint,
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
    <div className="flex flex-col gap-xl">
      <section>
        <h3 className="font-title-md text-title-md font-semibold text-on-surface mb-md">
          {dict.availability.requestTitle}
        </h3>
        <form action={formAction} className="flex flex-col gap-lg max-w-xl">
          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.availability.fields.type}
            </span>
            <select name="type" defaultValue="VACATION" required className={fieldClasses}>
              {TYPE_VALUES.map((value) => (
                <option key={value} value={value}>
                  {dict.availability.typeLabels[value]}
                </option>
              ))}
            </select>
          </label>

          <div className="flex flex-col sm:flex-row gap-md">
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.availability.fields.from}
              </span>
              <input type="date" name="startDate" required className={fieldClasses} />
            </label>
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.availability.fields.to}
              </span>
              <input type="date" name="endDate" required className={fieldClasses} />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.availability.fields.reason}{" "}
              <span className="font-normal text-on-surface-variant">
                {dict.common.optionalHint}
              </span>
            </span>
            <input
              type="text"
              name="reason"
              maxLength={200}
              placeholder={dict.availability.fields.reasonPlaceholder}
              className={fieldClasses}
            />
          </label>

          <div className="flex items-center gap-md">
            <button
              type="submit"
              disabled={isPending}
              className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-transparent bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
            >
              <Icon
                name={isPending ? "progress_activity" : "send"}
                className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
              />
              {isPending ? dict.availability.submitting : dict.availability.submitRequest}
            </button>
          </div>
        </form>
      </section>

      <section>
        <h3 className="font-title-md text-title-md font-semibold text-on-surface mb-md">
          {dict.availability.submittedTitle}
        </h3>
        {constraints.length === 0 ? (
          <p className="font-body-md text-body-md text-on-surface-variant">
            {dict.availability.emptyList}
          </p>
        ) : (
          <ul className="flex flex-col gap-sm max-w-xl">
            {constraints.map((c) => (
              <ConstraintRow key={c.id} constraint={c} dict={dict} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function ConstraintRow({ constraint, dict }: { constraint: MyConstraint; dict: Dictionary }) {
  const [isPending, startTransition] = useTransition();

  const onDelete = () => {
    startTransition(async () => {
      const result = await deleteAvailabilityConstraint({ id: constraint.id });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  const range =
    constraint.startDate === constraint.endDate
      ? constraint.startDate
      : `${constraint.startDate} → ${constraint.endDate}`;

  return (
    <li className="flex items-center justify-between gap-md bg-surface border border-outline-variant rounded-lg px-4 py-3">
      <div className="flex flex-col">
        <span className="font-label-md text-label-md font-semibold text-on-surface">
          {dict.availability.typeLabels[constraint.type as keyof typeof dict.availability.typeLabels] ??
            constraint.type}
          <span className="font-normal text-on-surface-variant"> · {range}</span>
        </span>
        {constraint.reason && (
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            {constraint.reason}
          </span>
        )}
      </div>
      <button
        type="button"
        onClick={onDelete}
        disabled={isPending}
        aria-label={dict.availability.removeAria}
        className="text-on-surface-variant hover:text-error transition-colors rounded-full p-1 disabled:opacity-50"
      >
        <Icon name={isPending ? "progress_activity" : "delete"} className={`text-[18px] ${isPending ? "animate-spin" : ""}`} />
      </button>
    </li>
  );
}
