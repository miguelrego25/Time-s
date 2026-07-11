import type { Shift, ShiftTone } from "@/lib/types";

interface ShiftCardProps {
  shift: Shift;
  /** Single-line layout for cells stacking two shifts (split days, §6.2). */
  compact?: boolean;
}

const toneContainerClasses: Record<ShiftTone, string> = {
  tertiary:
    "bg-tertiary-container/20 border-tertiary/30 hover:border-tertiary/50",
  primary: "bg-primary-container/10 border-primary/30 hover:border-primary/50",
  error: "bg-error-container/30 border-error/50",
  // Unassigned gap slot (§6.4): amber + dashed border = "please fill me".
  warning: "bg-warning-container/40 border-warning/60 border-dashed",
};

const toneTextClasses: Record<ShiftTone, string> = {
  tertiary: "text-tertiary",
  primary: "text-primary",
  error: "text-error",
  warning: "text-on-warning-container",
};

export function ShiftCard({ shift, compact = false }: ShiftCardProps) {
  if (compact) {
    return (
      <div
        className={`w-full h-full min-h-0 border rounded-md px-2 flex items-center gap-1.5 overflow-hidden hover:shadow-[0_1px_3px_0_rgba(0,0,0,0.05)] transition-all cursor-pointer ${toneContainerClasses[shift.tone]}`}
        title={`${shift.timeRange} · ${shift.label}`}
      >
        <span
          className={`font-label-sm text-label-sm font-semibold truncate ${toneTextClasses[shift.tone]}`}
        >
          {shift.timeRange}
        </span>
      </div>
    );
  }

  return (
    <div
      className={`w-full h-full border rounded-lg p-2 flex flex-col justify-center hover:shadow-[0_1px_3px_0_rgba(0,0,0,0.05)] transition-all cursor-pointer ${toneContainerClasses[shift.tone]}`}
    >
      <span
        className={`font-label-md text-label-md font-semibold ${toneTextClasses[shift.tone]}`}
      >
        {shift.timeRange}
      </span>
      <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
        {shift.label}
      </span>
    </div>
  );
}
