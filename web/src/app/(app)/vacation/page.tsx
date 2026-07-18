import { AllowancesPanel } from "@/components/vacation/AllowancesPanel";
import { NoStoreNotice } from "@/components/vacation/NoStoreNotice";
import { PendingApprovals } from "@/components/vacation/PendingApprovals";
import { VacationRequestForm } from "@/components/vacation/VacationRequestForm";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { canManageVacationAllowances, isAdmin, isManager } from "@/lib/authz";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getStores } from "@/lib/schedule-data";
import {
  getMyVacationRequests,
  getMyVacationUsage,
  getPendingVacationRequests,
  getVacationAllowances,
} from "@/lib/vacation-data";

/**
 * Vacation requests (user decision 2026-07-16). One route, content adapted to
 * the viewer's role — same pattern as /hours:
 * - Everyone: submit a request for themselves + see their own history/status
 *   ("My vacation requests"), unless they have no home store yet (shows
 *   NoStoreNotice instead — approval routes to that store's manager).
 * - MANAGER (own store) / ADMIN (every store): "Pending approvals" queue.
 * - ADMIN / HR: "Vacation allowances" — the annual per-employee quota.
 */
export default async function VacationPage() {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return <UnavailableState dict={dict} />;

  const [myRequests, myUsage, stores] = await Promise.all([
    getMyVacationRequests(user.id),
    getMyVacationUsage(user.id),
    getStores(),
  ]);

  const showApprovals = isAdmin(user) || isManager(user);
  const approvalScope = isAdmin(user) ? undefined : user.homeStoreId ? [user.homeStoreId] : [];
  const pending = showApprovals ? await getPendingVacationRequests(approvalScope) : [];

  const showAllowances = canManageVacationAllowances(user);
  const allowances = showAllowances ? await getVacationAllowances() : null;

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {dict.vacation.heading}
        </h2>
      </div>
      <div className="px-margin py-lg flex flex-col gap-2xl">
        <section>
          <p className="font-body-md text-body-md text-on-surface-variant mb-lg max-w-xl">
            {dict.vacation.intro}
          </p>
          {user.homeStoreId ? (
            <VacationRequestForm
              requests={myRequests}
              usedDays={myUsage.usedDays}
              allowance={user.vacationDaysPerYear}
            />
          ) : (
            <NoStoreNotice stores={stores} requests={myRequests} />
          )}
        </section>

        {showApprovals && (
          <section className="max-w-2xl">
            <PendingApprovals requests={pending} />
          </section>
        )}

        {showAllowances && allowances && (
          <section className="max-w-2xl">
            <AllowancesPanel year={allowances.year} rows={allowances.rows} />
          </section>
        )}
      </div>
    </main>
  );
}

function UnavailableState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="beach_access" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.common.notAvailable}
      </span>
    </main>
  );
}
