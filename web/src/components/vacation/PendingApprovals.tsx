"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { reviewVacationRequest } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { PendingVacationRequest } from "@/lib/vacation-data";

/**
 * Store manager (or ADMIN) approval queue. `requests` is server-loaded and
 * already scoped by lib/authz.ts::canApproveVacation (see app/(app)/vacation/
 * page.tsx) — a row disappears once reviewed because reviewVacationRequest's
 * revalidatePath("/vacation") refreshes the server-rendered list.
 */
export function PendingApprovals({ requests }: { requests: PendingVacationRequest[] }) {
  const dict = useTranslations();

  return (
    <div>
      <h3 className="font-title-md text-title-md font-semibold text-on-surface mb-md">
        {dict.vacation.approvals.heading}
      </h3>
      {requests.length === 0 ? (
        <p className="font-body-md text-body-md text-on-surface-variant">
          {dict.vacation.approvals.empty}
        </p>
      ) : (
        <ul className="flex flex-col gap-sm">
          {requests.map((r) => (
            <ApprovalRow key={r.id} request={r} />
          ))}
        </ul>
      )}
    </div>
  );
}

function ApprovalRow({ request }: { request: PendingVacationRequest }) {
  const dict = useTranslations();
  const [note, setNote] = useState("");
  const [isPending, startTransition] = useTransition();
  const [pendingDecision, setPendingDecision] = useState<"APPROVED" | "REJECTED" | null>(null);

  const decide = (decision: "APPROVED" | "REJECTED") => {
    setPendingDecision(decision);
    startTransition(async () => {
      const result = await reviewVacationRequest({
        id: request.id,
        decision,
        reviewNote: note.trim() || undefined,
      });
      if (result.ok) toast.success(result.message);
      else toast.error(result.message);
    });
  };

  const range =
    request.startDate === request.endDate
      ? request.startDate
      : `${request.startDate} → ${request.endDate}`;

  return (
    <li className="flex flex-col gap-sm bg-surface border border-outline-variant rounded-lg px-4 py-3">
      <div className="flex flex-col">
        <span className="font-label-md text-label-md font-semibold text-on-surface">
          {request.userName} <span className="font-normal text-on-surface-variant">· {range}</span>
        </span>
        <span className="font-label-sm text-label-sm text-on-surface-variant">{request.storeName}</span>
        {request.reason && (
          <span className="font-label-sm text-label-sm text-on-surface-variant mt-1">
            {request.reason}
          </span>
        )}
      </div>
      <div className="flex flex-col sm:flex-row gap-sm items-stretch sm:items-center">
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={200}
          placeholder={dict.vacation.approvals.reviewNotePlaceholder}
          disabled={isPending}
          className="flex-1 bg-surface border border-outline-variant rounded-lg px-3 py-1.5 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-60"
        />
        <div className="flex gap-sm">
          <button
            type="button"
            onClick={() => decide("REJECTED")}
            disabled={isPending}
            className="flex items-center gap-sm px-3 py-1.5 rounded-lg border border-error text-error font-label-md text-label-md font-semibold hover:bg-error/10 transition-colors disabled:opacity-60 disabled:pointer-events-none"
          >
            <Icon
              name={isPending && pendingDecision === "REJECTED" ? "progress_activity" : "close"}
              className={`text-[16px] ${isPending && pendingDecision === "REJECTED" ? "animate-spin" : ""}`}
            />
            {dict.vacation.approvals.reject}
          </button>
          <button
            type="button"
            onClick={() => decide("APPROVED")}
            disabled={isPending}
            className="flex items-center gap-sm px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60 disabled:pointer-events-none"
          >
            <Icon
              name={isPending && pendingDecision === "APPROVED" ? "progress_activity" : "check"}
              className={`text-[16px] ${isPending && pendingDecision === "APPROVED" ? "animate-spin" : ""}`}
            />
            {dict.vacation.approvals.approve}
          </button>
        </div>
      </div>
    </li>
  );
}
