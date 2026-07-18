import { HoursBankDetailView } from "@/components/hours/HoursBankDetail";
import { HoursBankOverview } from "@/components/hours/HoursBankOverview";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { canViewHoursBankOf, isAdmin, isEmployee } from "@/lib/authz";
import { getHoursBankOverview, getUserHoursBank } from "@/lib/hours-data";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";

interface HoursPageProps {
  /** Next 16: searchParams is a Promise (async request API). */
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

/**
 * Hours Bank (banco de horas): the balance of hours worked in PUBLISHED
 * schedules vs. weekly contract hours.
 *
 * RBAC (user request 2026-07-14): an EMPLOYEE sees only their own bank; a
 * MANAGER sees the bank of everyone homed at their store; an ADMIN sees every
 * employee in the company, grouped by store. The drill-down lives at
 * `/hours?user=<id>` and is re-checked server-side with canViewHoursBankOf —
 * URL tampering shows the same forbidden state as a missing id.
 */
export default async function HoursPage(props: HoursPageProps) {
  const searchParams = await props.searchParams;
  const { dict, locale } = await getT();
  // proxy.ts guarantees a session; the (app) layout guarantees a linked user.
  const user = await getCurrentUser();
  if (!user) return <UnavailableState dict={dict} />;

  const userParam = typeof searchParams.user === "string" ? searchParams.user : undefined;

  // Employees are pinned to their own bank, ignoring the URL — the same
  // choke-point pattern resolveViewStoreId applies to the store param.
  const targetId = isEmployee(user) ? user.id : userParam;

  if (targetId) {
    const detail = await getUserHoursBank(targetId, locale);
    const allowed =
      detail !== null &&
      canViewHoursBankOf(user, { id: detail.userId, homeStoreId: detail.homeStoreId });
    if (!allowed) return <ForbiddenState dict={dict} />;

    return (
      <PageFrame dict={dict}>
        <HoursBankDetailView detail={detail} backHref={isEmployee(user) ? undefined : "/hours"} />
      </PageFrame>
    );
  }

  // MANAGER/ADMIN overview. A manager is scoped to their home store; an admin
  // gets every store. (A manager without a valid home store has nothing to see.)
  const scope = isAdmin(user) ? undefined : user.homeStoreId ? [user.homeStoreId] : [];
  if (scope !== undefined && scope.length === 0) return <ForbiddenState dict={dict} />;

  const groups = await getHoursBankOverview(scope, locale);
  const total = groups.reduce((sum, g) => sum + g.employees.length, 0);

  return (
    <PageFrame dict={dict} badge={dict.hours.personCount(total)} intro={dict.hours.intro}>
      <HoursBankOverview groups={groups} />
    </PageFrame>
  );
}

/** Shared page chrome: header bar + content column, mirroring the Employees screen. */
function PageFrame({
  dict,
  badge,
  intro,
  children,
}: {
  dict: Dictionary;
  badge?: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {dict.hours.heading}
        </h2>
        {badge && (
          <span className="px-2 py-1 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm rounded-md border border-outline-variant/50">
            {badge}
          </span>
        )}
      </div>
      <div className="max-w-3xl px-margin py-lg">
        {intro && (
          <p className="font-body-md text-body-md text-on-surface-variant mb-lg">{intro}</p>
        )}
        {children}
      </div>
    </main>
  );
}

/** Shown when the requested bank is missing or outside the viewer's jurisdiction. */
function ForbiddenState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="lock" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.hours.forbidden.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.hours.forbidden.body}
      </span>
    </main>
  );
}

/** Mirrors the other pages' pre-provisioning empty state. */
function UnavailableState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="hourglass_empty" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.common.notAvailable}
      </span>
    </main>
  );
}
