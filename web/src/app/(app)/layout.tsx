import { UserButton } from "@clerk/nextjs";

import { AppShell } from "@/components/layout/AppShell";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { getT } from "@/lib/i18n/server";

/**
 * Route group for authenticated app pages (Schedules, Settings). Kept
 * separate from the root layout so /sign-in and /sign-up render standalone,
 * without the nav chrome. proxy.ts enforces that only signed-in users ever
 * reach this group; here we additionally enforce that the Clerk identity is
 * linked to a pre-provisioned employee row (see lib/auth.ts) before any page
 * underneath renders. Note this layout gates page renders, not Server Action
 * calls — those verify their own session independently (app/actions.ts).
 */
export default async function AppRouteGroupLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return <NotProvisionedState />;
  }

  return <AppShell role={currentUser.role}>{children}</AppShell>;
}

/** Signed in via Clerk, but no `User` row's email matches this account. */
async function NotProvisionedState() {
  const { dict } = await getT();
  return (
    <main className="flex-grow flex flex-col h-screen w-full overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="person_off" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.auth.notProvisioned.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant text-center max-w-sm">
        {dict.auth.notProvisioned.body}
      </span>
      <div className="mt-sm">
        <UserButton showName />
      </div>
    </main>
  );
}
