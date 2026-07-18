import { StoreSelect } from "@/components/schedule/StoreSelect";
import { EmployeeRoster } from "@/components/employees/EmployeeRoster";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import {
  accessibleStores,
  canManageEmployee,
  canViewRoster,
  isAdmin,
  resolveViewStoreId,
} from "@/lib/authz";
import { getStoreRoster } from "@/lib/employees-data";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getStores } from "@/lib/schedule-data";

interface EmployeesPageProps {
  /** Next 16: searchParams is a Promise (async request API). */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function EmployeesPage(props: EmployeesPageProps) {
  const searchParams = await props.searchParams;
  const { dict } = await getT();
  // proxy.ts guarantees a session; the (app) layout guarantees a linked user.
  const user = await getCurrentUser();
  if (!user) return <EmptyDatabaseState dict={dict} />;

  const stores = await getStores();
  if (stores.length === 0) {
    return <EmptyDatabaseState dict={dict} />;
  }

  // RBAC + isolation: pin non-admins to their own store, and forbid anyone who
  // can't view this store's roster (employees never reach this surface).
  const storeParam = typeof searchParams.store === "string" ? searchParams.store : undefined;
  const storeId = resolveViewStoreId(user, storeParam, stores);
  if (!storeId || !canViewRoster(user, storeId)) {
    return <ForbiddenState dict={dict} />;
  }
  const visibleStores = accessibleStores(user, stores);
  const storeName = stores.find((s) => s.id === storeId)?.name ?? "this store";

  const groups = await getStoreRoster(storeId);
  const total = groups.reduce((sum, g) => sum + g.employees.length, 0);

  // Every listed employee is homed at `storeId`, so one page-level check covers
  // the whole roster (ADMIN anywhere; MANAGER of this store). The editor only
  // exposes role/home-store to admins; the action re-checks all of this.
  const canEdit = canManageEmployee(user, storeId);
  const viewerIsAdmin = isAdmin(user);

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {dict.employees.heading}
          </h2>
          <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50">
            {dict.employees.personCount(total)}
          </span>
        </div>
        <StoreSelect stores={visibleStores} selectedStoreId={storeId} basePath="/employees" />
      </div>
      <div className="max-w-3xl px-margin py-lg">
        {total === 0 ? (
          <EmptyRosterState storeName={storeName} dict={dict} />
        ) : (
          <>
            <p className="font-body-md text-body-md text-on-surface-variant mb-lg">
              {dict.employees.introPrefix}
              <strong>{storeName}</strong>
              {dict.employees.introSuffix}
              {canEdit && dict.employees.introEditHint}
            </p>
            <EmployeeRoster
              groups={groups}
              stores={visibleStores}
              canEdit={canEdit}
              viewerIsAdmin={viewerIsAdmin}
              viewerId={user.id}
            />
          </>
        )}
      </div>
    </main>
  );
}

/** Store has no employees homed to it yet. */
function EmptyRosterState({ storeName, dict }: { storeName: string; dict: Dictionary }) {
  return (
    <div className="flex flex-col items-center justify-center gap-sm py-2xl text-center">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="group_off" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.employees.emptyRoster.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant max-w-sm">
        {dict.employees.emptyRoster.body(storeName)}
      </span>
    </div>
  );
}

/** Shown when a user without roster-view rights reaches this page. */
function ForbiddenState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="lock" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.employees.forbidden.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.employees.forbidden.body}
      </span>
    </main>
  );
}

/** Mirrors page.tsx's pre-seed empty state. */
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
