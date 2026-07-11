import { Icon } from "@/components/ui/Icon";

/** Dashed "+" affordance shown on hover over an empty schedule cell. */
export function EmptySlotButton() {
  return (
    <button className="w-8 h-8 rounded-full border border-dashed border-outline-variant flex items-center justify-center text-outline-variant hover:text-primary hover:border-primary hover:bg-primary/5 transition-colors opacity-0 group-hover:opacity-100">
      <Icon name="add" className="text-[18px]" />
    </button>
  );
}
