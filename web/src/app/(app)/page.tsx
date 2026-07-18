import { TopToolbar } from "@/components/schedule/TopToolbar";
import { EmployeeSidebar } from "@/components/schedule/EmployeeSidebar";
import { ScheduleGrid } from "@/components/schedule/ScheduleGrid";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { accessibleStores, canEditSchedule, canSeeDrafts, resolveViewStoreId } from "@/lib/authz";
import { mondayOfCurrentWeek, parseWeekParam } from "@/lib/dates";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getScheduleData, getStores } from "@/lib/schedule-data";

interface ScheduleBuilderPageProps {
  /** Next 16: searchParams is a Promise (async request API). */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ScheduleBuilderPage(props: ScheduleBuilderPageProps) {
  const searchParams = await props.searchParams;
  const t = await getT();
  const { dict } = t;
  // proxy.ts guarantees a session; the (app) layout guarantees a linked user.
  const user = await getCurrentUser();
  if (!user) return <EmptyDatabaseState dict={dict} />;

  const stores = await getStores();
  if (stores.length === 0) {
    return <EmptyDatabaseState dict={dict} />;
  }

  // RBAC + isolation: the store list is narrowed to what this user may see,
  // and a non-admin is pinned to their home store regardless of `?store=`.
  const visibleStores = accessibleStores(user, stores);
  const storeParam = typeof searchParams.store === "string" ? searchParams.store : undefined;
  const storeId = resolveViewStoreId(user, storeParam, stores);
  if (!storeId) return <NoStoreState dict={dict} />;

  const weekParam = typeof searchParams.week === "string" ? searchParams.week : undefined;
  const weekStart = parseWeekParam(weekParam) ?? mondayOfCurrentWeek();

  const canEdit = canEditSchedule(user, storeId);
  // Employees never receive draft shift data (enforced in the loader too).
  const view = await getScheduleData(storeId, weekStart, stores, t, {
    includeDrafts: canSeeDrafts(user),
  });
  if (!view) return <EmptyDatabaseState dict={dict} />;

  // Employee viewing an unpublished week: show a clear "not published" state
  // rather than an empty grid (the loader already withheld the draft data).
  if (!canSeeDrafts(user) && view.status !== "PUBLISHED") {
    return <NotPublishedState weekLabel={view.weekLabel} storeName={view.storeName} dict={dict} />;
  }

  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden relative">
      {view.status !== "PUBLISHED" && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-[0.03]">
          <span className="font-display text-[120px] font-bold text-on-background uppercase tracking-widest transform -rotate-12">
            {dict.schedule.draftWatermark}
          </span>
        </div>
      )}
      <TopToolbar
        weekLabel={view.weekLabel}
        weekParam={view.weekParam}
        prevWeekParam={view.prevWeekParam}
        nextWeekParam={view.nextWeekParam}
        stores={visibleStores}
        selectedStoreId={view.storeId}
        status={view.status}
        hasShifts={view.shifts.length > 0}
        canEdit={canEdit}
      />
      {/* Schedule Canvas */}
      <div className="flex-grow flex overflow-hidden bg-background relative z-10">
        <EmployeeSidebar groups={view.groups} />
        <ScheduleGrid
          days={view.days}
          groups={view.groups}
          shifts={view.shifts}
          storeId={view.storeId}
          weekParam={view.weekParam}
          editable={canEdit && view.status !== "PUBLISHED"}
        />
      </div>
    </main>
  );
}

/** Non-admin whose account has no valid home store to show. */
function NoStoreState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="storefront" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.schedule.noStoreState.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.schedule.noStoreState.body}
      </span>
    </main>
  );
}

/** Employee-facing state for a week that hasn't been published yet. */
function NotPublishedState({
  weekLabel,
  storeName,
  dict,
}: {
  weekLabel: string;
  storeName: string;
  dict: Dictionary;
}) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="event_busy" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.schedule.notPublishedState.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.schedule.notPublishedState.body(storeName, weekLabel)}
      </span>
    </main>
  );
}

/** Friendly pre-seed state: the DB is reachable but has no stores yet. */
function EmptyDatabaseState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="storefront" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.common.emptyDatabase.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant">
        {dict.common.emptyDatabase.body}
        <code className="font-semibold">npm run db:seed</code>
      </span>
    </main>
  );
}
