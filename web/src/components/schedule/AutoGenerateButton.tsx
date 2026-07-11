"use client";

import { useActionState } from "react";

import { generateSchedule, type GenerateState } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";

interface AutoGenerateButtonProps {
  storeId: string;
  weekParam: string;
}

export function AutoGenerateButton({ storeId, weekParam }: AutoGenerateButtonProps) {
  const [state, formAction, isPending] = useActionState<GenerateState | null, FormData>(
    generateSchedule,
    null,
  );

  return (
    <div className="relative">
      <form action={formAction}>
        <input type="hidden" name="storeId" value={storeId} />
        <input type="hidden" name="week" value={weekParam} />
        <button
          type="submit"
          disabled={isPending}
          className="flex items-center gap-sm px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-on-surface font-label-md text-label-md hover:bg-surface-container-low transition-colors shadow-[0_1px_2px_0_rgba(0,0,0,0.05)] disabled:opacity-60 disabled:pointer-events-none"
        >
          <Icon
            name={isPending ? "progress_activity" : "magic_button"}
            className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
          />
          {isPending ? "Generating…" : "Auto-Generate"}
        </button>
      </form>
      {state && !isPending && <ResultBanner state={state} />}
    </div>
  );
}

function ResultBanner({ state }: { state: GenerateState }) {
  const hasGaps = (state.summary?.gaps ?? 0) > 0;
  const accent = !state.ok
    ? "border-error/50 bg-error-container/40 text-on-error-container"
    : hasGaps
      ? "border-warning/60 bg-warning-container/60 text-on-warning-container"
      : "border-tertiary/40 bg-tertiary-container/20 text-on-surface";
  const icon = !state.ok ? "error" : hasGaps ? "warning" : "check_circle";

  return (
    <div
      role="status"
      className={`absolute right-0 top-full mt-2 w-80 z-30 rounded-lg border p-3 shadow-[0_4px_12px_-2px_rgba(0,0,0,0.12)] ${accent}`}
    >
      <div className="flex items-start gap-sm">
        <Icon name={icon} className="text-[18px] mt-0.5" />
        <div className="flex flex-col gap-1">
          <span className="font-label-md text-label-md font-semibold">{state.message}</span>
          {state.summary && (
            <>
              <span className="font-label-sm text-label-sm">
                {state.summary.shifts} shifts · {state.summary.hours}h ·{" "}
                {state.summary.coveragePercent}% coverage
              </span>
              {state.summary.gaps > 0 && (
                <span className="font-label-sm text-label-sm">
                  {state.summary.gaps} open slot{state.summary.gaps === 1 ? "" : "s"} (
                  {state.summary.gapHours}h) left for manual assignment
                </span>
              )}
              {state.summary.conflicts > 0 && (
                <span className="font-label-sm text-label-sm">
                  {state.summary.conflicts} conflict
                  {state.summary.conflicts === 1 ? "" : "s"} flagged on the canvas
                </span>
              )}
              {state.summary.warnings.map((warning) => (
                <span key={warning} className="font-label-sm text-label-sm opacity-80">
                  {warning}
                </span>
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
