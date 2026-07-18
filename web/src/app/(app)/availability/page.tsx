import { AvailabilityManager } from "@/components/availability/AvailabilityManager";
import { Icon } from "@/components/ui/Icon";
import { getCurrentUser } from "@/lib/auth";
import { getMyConstraints } from "@/lib/availability-data";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";

/**
 * Employee self-service (Phase 5.3): submit and withdraw one's OWN
 * availability constraints. Available to every authenticated, provisioned
 * user — the (app) layout already guarantees a linked roster record, and the
 * actions bind every write to the session user (never to input).
 */
export default async function AvailabilityPage() {
  const { dict } = await getT();
  const user = await getCurrentUser();
  if (!user) return <UnavailableState dict={dict} />;

  const constraints = await getMyConstraints(user.id);

  return (
    <main className="flex-grow h-screen overflow-y-auto bg-background">
      <div className="flex-none px-margin py-md border-b border-outline-variant bg-surface flex items-center gap-sm">
        <h2 className="font-headline-sm text-headline-sm font-semibold text-on-surface">
          {dict.availability.heading}
        </h2>
      </div>
      <div className="px-margin py-lg">
        <p className="font-body-md text-body-md text-on-surface-variant mb-lg max-w-xl">
          {dict.availability.intro}
        </p>
        <AvailabilityManager constraints={constraints} />
      </div>
    </main>
  );
}

function UnavailableState({ dict }: { dict: Dictionary }) {
  return (
    <main className="flex-grow flex flex-col h-screen overflow-hidden items-center justify-center gap-sm bg-background">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="event_busy" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-headline-sm text-headline-sm font-semibold text-on-surface">
        {dict.common.notAvailable}
      </span>
    </main>
  );
}
