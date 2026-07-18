"use client";

import { useActionState, useEffect, useRef, useTransition } from "react";
import { toast } from "sonner";

import { submitVacationRequest, withdrawVacationRequest, type MutationResult } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { MyVacationRequest, VacationStatus } from "@/lib/vacation-data";

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none";

interface VacationRequestFormProps {
  requests: MyVacationRequest[];
  usedDays: number;
  allowance: number;
}

/** Employee self-service: submit a vacation request, see own history + status. */
export function VacationRequestForm({ requests, usedDays, allowance }: VacationRequestFormProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<MutationResult | null, FormData>(
    submitVacationRequest,
    null,
  );

  const lastShown = useRef<MutationResult | null>(null);
  useEffect(() => {
    if (!state || state === lastShown.current) return;
    lastShown.current = state;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);

  const remaining = Math.max(0, allowance - usedDays);

  return (
    <div className="flex flex-col gap-xl">
      <section>
        <div className="flex flex-wrap items-center gap-sm mb-1">
          <h3 className="font-title-md text-title-md font-semibold text-on-surface">
            {dict.vacation.requestTitle}
          </h3>
          <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50">
            {dict.vacation.balance.usedOf(usedDays, allowance)}
          </span>
        </div>
        <p className="font-label-sm text-label-sm text-on-surface-variant mb-md">
          {dict.vacation.balance.remaining(remaining)}
        </p>
        <form action={formAction} className="flex flex-col gap-lg max-w-xl">
          <div className="flex flex-col sm:flex-row gap-md">
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.vacation.fields.from}
              </span>
              <input type="date" name="startDate" required className={fieldClasses} />
            </label>
            <label className="flex flex-col gap-1 flex-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.vacation.fields.to}
              </span>
              <input type="date" name="endDate" required className={fieldClasses} />
            </label>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.vacation.fields.reason}{" "}
              <span className="font-normal text-on-surface-variant">{dict.common.optionalHint}</span>
            </span>
            <input
              type="text"
              name="reason"
              maxLength={200}
              placeholder={dict.vacation.fields.reasonPlaceholder}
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
              {isPending ? dict.vacation.submitting : dict.vacation.submitRequest}
            </button>
          </div>
        </form>
      </section>

      <VacationRequestList requests={requests} />
    </div>
  );
}

/** The "submitted requests" list, reused by the no-store notice too. */
export function VacationRequestList({ requests }: { requests: MyVacationRequest[] }) {
  const dict = useTranslations();
  return (
    <section>
      <h3 className="font-title-md text-title-md font-semibold text-on-surface mb-md">
        {dict.vacation.submittedTitle}
      </h3>
      {requests.length === 0 ? (
        <p className="font-body-md text-body-md text-on-surface-variant">{dict.vacation.emptyList}</p>
      ) : (
        <ul className="flex flex-col gap-sm max-w-xl">
          {requests.map((r) => (
            <RequestRow key={r.id} request={r} dict={dict} />
          ))}
        </ul>
      )}
    </section>
  );
}

const STATUS_TONE: Record<VacationStatus, string> = {
  PENDING: "bg-surface-variant text-on-surface-variant border-outline-variant/50",
  APPROVED: "bg-tertiary-container text-on-tertiary-container border-transparent",
  REJECTED: "bg-error-container text-on-error-container border-transparent",
};

function RequestRow({ request, dict }: { request: MyVacationRequest; dict: Dictionary }) {
  const [isPending, startTransition] = useTransition();

  const onWithdraw = () => {
    startTransition(async () => {
      const result = await withdrawVacationRequest({ id: request.id });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  const range =
    request.startDate === request.endDate
      ? request.startDate
      : `${request.startDate} → ${request.endDate}`;

  return (
    <li className="flex items-center justify-between gap-md bg-surface border border-outline-variant rounded-lg px-4 py-3">
      <div className="flex flex-col gap-1">
        <span className="font-label-md text-label-md font-semibold text-on-surface flex items-center gap-sm">
          {range}
          <span
            className={`px-2 py-0.5 rounded-md border font-label-sm text-label-sm ${STATUS_TONE[request.status]}`}
          >
            {dict.vacation.statusLabels[request.status]}
          </span>
        </span>
        {request.reason && (
          <span className="font-label-sm text-label-sm text-on-surface-variant">{request.reason}</span>
        )}
        {request.status !== "PENDING" && request.reviewNote && (
          <span className="font-label-sm text-label-sm text-on-surface-variant italic">
            “{request.reviewNote}”
          </span>
        )}
      </div>
      {request.status === "PENDING" && (
        <button
          type="button"
          onClick={onWithdraw}
          disabled={isPending}
          aria-label={dict.vacation.withdrawAria}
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
