"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";

import { generateSchedule, type GenerateState } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { formatHours } from "@/lib/hours-view";
import { useLocale, useTranslations } from "@/lib/i18n/I18nProvider";

interface AutoGenerateButtonProps {
  storeId: string;
  weekParam: string;
  /** True when the visible week already has shifts that a regen would replace. */
  hasShifts: boolean;
}

const buttonClasses =
  "flex items-center gap-sm px-3 py-1.5 rounded-lg border border-outline-variant bg-surface text-on-surface font-label-md text-label-md hover:bg-surface-container-low transition-colors shadow-[0_1px_2px_0_rgba(0,0,0,0.05)] disabled:opacity-60 disabled:pointer-events-none";

/** Which popover (if any) is open under the button. */
type Step = "idle" | "choose" | "manualConflict";

const primaryButtonClasses =
  "px-3 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors";
const secondaryButtonClasses =
  "px-3 py-1.5 rounded-lg border border-outline-variant text-on-surface font-label-md text-label-md hover:bg-surface-container-low transition-colors";

export function AutoGenerateButton({ storeId, weekParam, hasShifts }: AutoGenerateButtonProps) {
  const dict = useTranslations();
  const [state, formAction, isPending] = useActionState<GenerateState | null, FormData>(
    generateSchedule,
    null,
  );
  // Regen wipes and rebuilds the week (§5.8), so guard against clobbering manual
  // edits: when shifts already exist, the trigger opens a choice instead of
  // submitting straight away — keep the manual edits (fill around them) or
  // start fresh. If "keep" can't produce a legal schedule, the result flips
  // this into a second popover instead of the usual toast.
  const [step, setStep] = useState<Step>("idle");

  // Open the "couldn't build around your edits" popover for a manualConflict
  // result — adjusted directly during render (React's sanctioned pattern for
  // reacting to a changed value without an extra effect-driven render pass:
  // https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes),
  // not inside the toast effect below, since a setState call inside an effect
  // body would otherwise trip the "no setState in an effect" lint rule.
  const [handledState, setHandledState] = useState<GenerateState | null>(null);
  if (state && state !== handledState) {
    setHandledState(state);
    if (state.manualConflict) setStep("manualConflict");
  }

  // Surface every other outcome as a toast once per completed run (the
  // `[state]` dependency already guarantees this fires only when a new
  // action result arrives). The detailed coverage/gap/conflict summary rides
  // along as the toast description.
  useEffect(() => {
    if (!state) return;
    if (state.manualConflict) return; // handled synchronously above instead
    const hasGaps = (state.summary?.gaps ?? 0) > 0;
    const options = { description: <GenerateSummary state={state} />, duration: 8000 };
    if (!state.ok) toast.error(state.message, options);
    else if (hasGaps) toast.warning(state.message, options);
    else toast.success(state.message, options);
  }, [state]);

  const label = (
    <>
      <Icon
        name={isPending ? "progress_activity" : "magic_button"}
        className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
      />
      {isPending ? dict.generate.generating : dict.generate.autoGenerate}
    </>
  );

  return (
    <div className="relative">
      <form action={formAction}>
        <input type="hidden" name="storeId" value={storeId} />
        <input type="hidden" name="week" value={weekParam} />
        {hasShifts ? (
          <button
            type="button"
            disabled={isPending}
            onClick={() => setStep((v) => (v === "idle" ? "choose" : "idle"))}
            aria-haspopup="dialog"
            aria-expanded={step !== "idle"}
            className={buttonClasses}
          >
            {label}
          </button>
        ) : (
          <button type="submit" name="mode" value="replace" disabled={isPending} className={buttonClasses}>
            {label}
          </button>
        )}

        {step === "choose" && !isPending && (
          <div
            role="dialog"
            aria-label={dict.generate.chooseDialog.ariaLabel}
            className="absolute right-0 top-full mt-2 w-80 z-40 rounded-lg border border-outline-variant bg-surface p-3 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.18)]"
          >
            <div className="flex items-start gap-sm">
              <Icon name="warning" className="text-[18px] text-warning mt-0.5" />
              <div className="flex flex-col gap-2">
                <span className="font-label-md text-label-md text-on-surface">
                  {dict.generate.chooseDialog.body}
                </span>
                <div className="flex flex-wrap items-center gap-sm">
                  <button
                    type="submit"
                    name="mode"
                    value="preserve"
                    onClick={() => setStep("idle")}
                    className={primaryButtonClasses}
                  >
                    {dict.generate.chooseDialog.keepEdits}
                  </button>
                  <button
                    type="submit"
                    name="mode"
                    value="replace"
                    onClick={() => setStep("idle")}
                    className={secondaryButtonClasses}
                  >
                    {dict.generate.chooseDialog.startFresh}
                  </button>
                  <button type="button" onClick={() => setStep("idle")} className={secondaryButtonClasses}>
                    {dict.common.cancel}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === "manualConflict" && !isPending && (
          <div
            role="dialog"
            aria-label={dict.generate.manualConflictDialog.ariaLabel}
            className="absolute right-0 top-full mt-2 w-80 z-40 rounded-lg border border-outline-variant bg-surface p-3 shadow-[0_8px_24px_-4px_rgba(0,0,0,0.18)]"
          >
            <div className="flex items-start gap-sm">
              <Icon name="error" className="text-[18px] text-error mt-0.5" />
              <div className="flex flex-col gap-2">
                <span className="font-label-md text-label-md text-on-surface">
                  {dict.generate.manualConflictDialog.body}
                </span>
                <div className="flex flex-wrap items-center gap-sm">
                  <button
                    type="submit"
                    name="mode"
                    value="replace"
                    onClick={() => setStep("idle")}
                    className={primaryButtonClasses}
                  >
                    {dict.generate.manualConflictDialog.startFresh}
                  </button>
                  <button type="button" onClick={() => setStep("idle")} className={secondaryButtonClasses}>
                    {dict.generate.manualConflictDialog.keepEditingManually}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}

/** Compact coverage/gap/conflict breakdown shown inside the result toast. */
function GenerateSummary({ state }: { state: GenerateState }) {
  const dict = useTranslations();
  const locale = useLocale();
  if (!state.summary) return null;
  const { shifts, hours, coveragePercent, gaps, gapHours, conflicts, warnings } = state.summary;
  return (
    <span className="flex flex-col gap-0.5 text-label-sm">
      <span>{dict.generate.summary.stats(shifts, formatHours(hours, locale), coveragePercent)}</span>
      {gaps > 0 && (
        <span>{dict.generate.summary.gapsLine(gaps, formatHours(gapHours, locale))}</span>
      )}
      {conflicts > 0 && <span>{dict.generate.summary.conflictsLine(conflicts)}</span>}
      {warnings.map((warning) => (
        <span key={warning} className="opacity-80">
          {warning}
        </span>
      ))}
    </span>
  );
}
