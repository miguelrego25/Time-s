import Link from "next/link";

import { AutoGenerateButton } from "@/components/schedule/AutoGenerateButton";
import { PublishButton } from "@/components/schedule/PublishButton";
import { StoreSelect } from "@/components/schedule/StoreSelect";
import { Icon } from "@/components/ui/Icon";
import { getT } from "@/lib/i18n/server";
import type { ScheduleStatusView, StoreOption } from "@/lib/types";

interface TopToolbarProps {
  weekLabel: string;
  weekParam: string;
  prevWeekParam: string;
  nextWeekParam: string;
  stores: StoreOption[];
  selectedStoreId: string;
  status: ScheduleStatusView;
  /** True when the visible week already has shifts (drives the regen guard). */
  hasShifts: boolean;
  /**
   * Whether the current user may modify this store's schedule (Phase 5.3).
   * When false, the Auto-Generate and Publish actions are not rendered at all
   * — the data-layer actions reject them regardless (defense in depth).
   */
  canEdit: boolean;
}

export async function TopToolbar({
  weekLabel,
  weekParam,
  prevWeekParam,
  nextWeekParam,
  stores,
  selectedStoreId,
  status,
  hasShifts,
  canEdit,
}: TopToolbarProps) {
  const { dict } = await getT();
  const isPublished = status === "PUBLISHED";
  const weekHref = (week: string) => `/?store=${selectedStoreId}&week=${week}`;

  return (
    <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-md">
      <div className="flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface mr-4">
          {dict.schedule.toolbarTitle}
        </h2>
        {isPublished ? (
          <span className="px-2 py-1 bg-tertiary-container/20 text-tertiary font-label-sm text-label-sm rounded-md border border-tertiary/30 flex items-center gap-1">
            <Icon name="check_circle" className="text-[14px]" />
            {dict.schedule.published}
          </span>
        ) : (
          <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50 flex items-center gap-1">
            <Icon name="edit_note" className="text-[14px]" />
            {dict.schedule.unpublishedDraft}
          </span>
        )}
      </div>
      <div className="flex items-center gap-sm flex-wrap">
        {/* Date Selector */}
        <div className="flex items-center bg-surface-container-low border border-outline-variant rounded-lg p-1">
          <Link
            href={weekHref(prevWeekParam)}
            aria-label={dict.schedule.prevWeekAria}
            className="p-1 hover:bg-surface-variant rounded-md text-on-surface-variant transition-colors"
          >
            <Icon name="chevron_left" className="text-[18px]" />
          </Link>
          <span className="font-label-md text-label-md font-semibold px-3 text-on-surface">
            {weekLabel}
          </span>
          <Link
            href={weekHref(nextWeekParam)}
            aria-label={dict.schedule.nextWeekAria}
            className="p-1 hover:bg-surface-variant rounded-md text-on-surface-variant transition-colors"
          >
            <Icon name="chevron_right" className="text-[18px]" />
          </Link>
        </div>
        {/* Store Selector */}
        <StoreSelect
          stores={stores}
          selectedStoreId={selectedStoreId}
          basePath="/"
          extraParams={{ week: weekParam }}
        />
        {/* Actions — only for users who may edit this store's schedule. */}
        {canEdit && (
          <>
            <div className="h-6 w-px bg-outline-variant mx-1 hidden sm:block"></div>
            <AutoGenerateButton
              storeId={selectedStoreId}
              weekParam={weekParam}
              hasShifts={hasShifts}
            />
            <PublishButton
              storeId={selectedStoreId}
              weekParam={weekParam}
              isPublished={isPublished}
            />
          </>
        )}
      </div>
    </div>
  );
}
