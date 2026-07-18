import { StoresOverview } from "@/components/stores/StoresOverview";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { canManageStores } from "@/lib/authz";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getStoresOverview } from "@/lib/stores-data";

/**
 * ADMIN-only Stores screen (PRD §3.1: "Criação/Edição de Lojas e Gestores").
 * Lists every store with a headcount and lets an admin create a store or
 * edit its name/hours. Scheduling parameters live on Settings; roster and
 * manager assignment live on Employees — this screen only owns identity.
 */
export default async function StoresPage() {
  const { dict } = await getT();
  // proxy.ts guarantees a session; the (app) layout guarantees a linked user.
  const user = await getCurrentUser();
  if (!user) return <EmptyDatabaseState dict={dict} />;

  if (!canManageStores(user)) {
    return <ForbiddenState dict={dict} />;
  }

  const stores = await getStoresOverview();

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {dict.stores.heading}
        </h2>
        <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50">
          {dict.stores.countBadge(stores.length)}
        </span>
      </div>
      <div className="max-w-3xl px-margin py-lg">
        {stores.length === 0 ? (
          <EmptyStoresState dict={dict} />
        ) : (
          <p className="font-body-md text-body-md text-on-surface-variant mb-lg">
            {dict.stores.description}
          </p>
        )}
        <StoresOverview stores={stores} />
      </div>
    </main>
  );
}

/** No stores exist yet — the "New store" action above is how you create the first one. */
function EmptyStoresState({ dict }: { dict: Dictionary }) {
  return (
    <div className="flex flex-col items-center justify-center gap-sm py-2xl text-center">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="storefront" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.stores.emptyState.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant max-w-sm">
        {dict.stores.emptyState.body}
      </span>
    </div>
  );
}

/** Shown when a non-admin reaches this page directly (nav hides it, this is defense in depth). */
function ForbiddenState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="lock" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.stores.forbidden.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.stores.forbidden.body}
      </span>
    </main>
  );
}

/** Mirrors the other pages' pre-provisioning empty state. */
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
