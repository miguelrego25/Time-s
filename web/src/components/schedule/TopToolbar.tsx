import Link from "next/link";

import { publishSchedule } from "@/app/actions";
import { AutoGenerateButton } from "@/components/schedule/AutoGenerateButton";
import { StoreSelect } from "@/components/schedule/StoreSelect";
import { Icon } from "@/components/ui/Icon";
import type { ScheduleStatusView, StoreOption } from "@/lib/types";

interface TopToolbarProps {
  weekLabel: string;
  weekParam: string;
  prevWeekParam: string;
  nextWeekParam: string;
  stores: StoreOption[];
  selectedStoreId: string;
  status: ScheduleStatusView;
}

export function TopToolbar({
  weekLabel,
  weekParam,
  prevWeekParam,
  nextWeekParam,
  stores,
  selectedStoreId,
  status,
}: TopToolbarProps) {
  const isPublished = status === "PUBLISHED";
  const weekHref = (week: string) => `/?store=${selectedStoreId}&week=${week}`;

  return (
    <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-md">
      <div className="flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface mr-4">
          Schedule Builder
        </h2>
        {isPublished ? (
          <span className="px-2 py-1 bg-tertiary-container/20 text-tertiary font-label-sm text-label-sm rounded-md border border-tertiary/30 flex items-center gap-1">
            <Icon name="check_circle" className="text-[14px]" />
            Published
          </span>
        ) : (
          <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50 flex items-center gap-1">
            <Icon name="edit_note" className="text-[14px]" />
            Unpublished Draft
          </span>
        )}
      </div>
      <div className="flex items-center gap-sm flex-wrap">
        {/* Date Selector */}
        <div className="flex items-center bg-surface-container-low border border-outline-variant rounded-lg p-1">
          <Link
            href={weekHref(prevWeekParam)}
            aria-label="Previous week"
            className="p-1 hover:bg-surface-variant rounded-md text-on-surface-variant transition-colors"
          >
            <Icon name="chevron_left" className="text-[18px]" />
          </Link>
          <span className="font-label-md text-label-md font-semibold px-3 text-on-surface">
            {weekLabel}
          </span>
          <Link
            href={weekHref(nextWeekParam)}
            aria-label="Next week"
            className="p-1 hover:bg-surface-variant rounded-md text-on-surface-variant transition-colors"
          >
            <Icon name="chevron_right" className="text-[18px]" />
          </Link>
        </div>
        {/* Store Selector */}
        <StoreSelect
          stores={stores}
          selectedStoreId={selectedStoreId}
          weekParam={weekParam}
        />
        <div className="h-6 w-px bg-outline-variant mx-1 hidden sm:block"></div>
        {/* Actions */}
        <AutoGenerateButton storeId={selectedStoreId} weekParam={weekParam} />
        <form action={publishSchedule}>
          <input type="hidden" name="storeId" value={selectedStoreId} />
          <input type="hidden" name="week" value={weekParam} />
          <button
            type="submit"
            disabled={isPublished}
            className="flex items-center gap-sm px-4 py-1.5 rounded-lg border border-transparent bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] relative overflow-hidden group disabled:opacity-60 disabled:pointer-events-none"
          >
            <div className="absolute inset-x-0 top-0 h-px bg-white/20"></div>
            <Icon name="publish" className="text-[16px]" />
            {isPublished ? "Published" : "Publish Schedule"}
          </button>
        </form>
      </div>
    </div>
  );
}
