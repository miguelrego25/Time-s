import { Icon } from "@/components/ui/Icon";
import type { ShiftConflict, ConflictType } from "@/lib/types";

interface ConflictIndicatorProps {
  conflict: ShiftConflict;
}

const conflictIcons: Record<ConflictType, string> = {
  overlap: "warning",
  overtime: "schedule",
  rank2_alone: "person_off",
  unavailable: "event_busy",
};

export function ConflictIndicator({ conflict }: ConflictIndicatorProps) {
  return (
    <div
      className="absolute -top-1 -right-1 z-20 bg-error text-on-error rounded-full w-5 h-5 flex items-center justify-center shadow-sm"
      title={conflict.message}
    >
      <Icon name={conflictIcons[conflict.type]} className="text-[12px]" />
    </div>
  );
}
