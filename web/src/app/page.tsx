import { TopToolbar } from "@/components/schedule/TopToolbar";
import { EmployeeSidebar } from "@/components/schedule/EmployeeSidebar";
import { ScheduleGrid } from "@/components/schedule/ScheduleGrid";
import { Icon } from "@/components/ui/Icon";
import { mondayOfCurrentWeek, parseWeekParam } from "@/lib/dates";
import { getScheduleData, getStores } from "@/lib/schedule-data";

interface ScheduleBuilderPageProps {
  /** Next 16: searchParams is a Promise (async request API). */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function ScheduleBuilderPage(props: ScheduleBuilderPageProps) {
  const searchParams = await props.searchParams;
  const stores = await getStores();

  if (stores.length === 0) {
    return <EmptyDatabaseState />;
  }

  // URL is the source of truth: /?store=<id>&week=<YYYY-MM-DD Monday>.
  // Invalid or missing params fall back to the first store / current week.
  const storeParam = typeof searchParams.store === "string" ? searchParams.store : undefined;
  const storeId = stores.some((s) => s.id === storeParam) ? storeParam! : stores[0].id;
  const weekParam = typeof searchParams.week === "string" ? searchParams.week : undefined;
  const weekStart = parseWeekParam(weekParam) ?? mondayOfCurrentWeek();

  const view = await getScheduleData(storeId, weekStart, stores);
  if (!view) return <EmptyDatabaseState />;

  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden relative">
      {view.status !== "PUBLISHED" && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-[0.03]">
          <span className="font-display text-[120px] font-bold text-on-background uppercase tracking-widest transform -rotate-12">
            DRAFT
          </span>
        </div>
      )}
      <TopToolbar
        weekLabel={view.weekLabel}
        weekParam={view.weekParam}
        prevWeekParam={view.prevWeekParam}
        nextWeekParam={view.nextWeekParam}
        stores={view.stores}
        selectedStoreId={view.storeId}
        status={view.status}
      />
      {/* Schedule Canvas */}
      <div className="flex-grow flex overflow-hidden bg-background relative z-10">
        <EmployeeSidebar
          groups={view.groups}
          unassignedCount={view.unassignedShifts.length}
        />
        <ScheduleGrid
          days={view.days}
          groups={view.groups}
          shifts={view.shifts}
          unassignedShifts={view.unassignedShifts}
        />
      </div>
    </main>
  );
}

/** Friendly pre-seed state: the DB is reachable but has no stores yet. */
function EmptyDatabaseState() {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="storefront" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        No stores yet
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant">
        Seed the database to get started: <code className="font-semibold">npm run db:seed</code>
      </span>
    </main>
  );
}
