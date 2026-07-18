import { StoreSelect } from "@/components/schedule/StoreSelect";
import { HolidaysPanel } from "@/components/settings/HolidaysPanel";
import { StoreSettingsForm } from "@/components/settings/StoreSettingsForm";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { accessibleStores, canConfigureStore, isAdmin, resolveViewStoreId } from "@/lib/authz";
import { listHolidays } from "@/lib/holidays-data";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getStores } from "@/lib/schedule-data";
import { getStoreSettings } from "@/lib/settings-data";

interface SettingsPageProps {
  /** Next 16: searchParams is a Promise (async request API). */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

export default async function SettingsPage(props: SettingsPageProps) {
  const searchParams = await props.searchParams;
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return <EmptyDatabaseState dict={dict} />;

  const stores = await getStores();
  if (stores.length === 0) {
    return <EmptyDatabaseState dict={dict} />;
  }

  // RBAC + isolation: pin non-admins to their own store; forbid anyone who
  // can't configure it (employees). The data-layer action enforces the same.
  const storeParam = typeof searchParams.store === "string" ? searchParams.store : undefined;
  const storeId = resolveViewStoreId(user, storeParam, stores);
  if (!storeId || !canConfigureStore(user, storeId)) {
    return <ForbiddenState dict={dict} />;
  }
  const visibleStores = accessibleStores(user, stores);

  const [store, holidays] = await Promise.all([getStoreSettings(storeId), listHolidays(storeId)]);
  if (!store) return <EmptyDatabaseState dict={dict} />;

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex flex-col sm:flex-row sm:items-center justify-between gap-md">
        <div className="flex items-center gap-sm">
          <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
            {dict.settings.heading}
          </h2>
        </div>
        <StoreSelect stores={visibleStores} selectedStoreId={storeId} basePath="/settings" />
      </div>
      <div className="max-w-2xl px-margin py-lg flex flex-col gap-xl">
        <div>
          <p className="font-body-md text-body-md text-on-surface-variant mb-lg">
            {dict.settings.intro(store.name)}
          </p>
          <StoreSettingsForm key={store.id} store={store} />
        </div>
        <HolidaysPanel key={store.id} storeId={storeId} holidays={holidays} canManageGlobal={isAdmin(user)} />
      </div>
    </main>
  );
}

/** Shown when a user without configuration rights reaches Settings. */
function ForbiddenState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="lock" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.settings.forbidden.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.settings.forbidden.body}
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
