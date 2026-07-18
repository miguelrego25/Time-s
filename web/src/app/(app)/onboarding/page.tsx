import { OnboardingForm } from "@/components/onboarding/OnboardingForm";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { canOnboardEmployees, isHR, rolesAssignableBy } from "@/lib/authz";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import { getStores } from "@/lib/schedule-data";

/**
 * HR's first responsibility (user request 2026-07-16): create a new
 * pre-provisioned roster row. ADMIN may onboard anyone (incl. another ADMIN
 * or HR); HR may only onboard EMPLOYEE/MANAGER — see
 * lib/authz.ts::rolesAssignableBy, the single source of truth this page and
 * the `createEmployee` action both defer to.
 */
export default async function OnboardingPage() {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user || !canOnboardEmployees(user)) {
    return <ForbiddenState dict={dict} />;
  }

  const stores = await getStores();
  const assignableRoles = rolesAssignableBy(user);

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {dict.onboarding.heading}
        </h2>
      </div>
      <div className="max-w-xl px-margin py-lg">
        <p className="font-body-md text-body-md text-on-surface-variant mb-lg">
          {dict.onboarding.intro}
          {isHR(user) && <span className="block mt-1">{dict.onboarding.hrRoleHint}</span>}
        </p>
        <OnboardingForm stores={stores} assignableRoles={assignableRoles} />
      </div>
    </main>
  );
}

/** Shown to anyone without onboarding rights (not ADMIN or HR). */
function ForbiddenState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="lock" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.onboarding.forbidden.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.onboarding.forbidden.body}
      </span>
    </main>
  );
}
