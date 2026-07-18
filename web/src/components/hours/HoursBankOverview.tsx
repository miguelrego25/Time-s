import Link from "next/link";

import { balanceToneClass } from "@/components/hours/balance-tone";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { formatSignedHours } from "@/lib/hours-view";
import { getT } from "@/lib/i18n/server";
import type { HoursBankStoreGroup } from "@/lib/types";

/**
 * Manager/admin overview: employees grouped by home store, one accumulated
 * balance per person. Server Component — rows are plain links into the
 * per-user breakdown (`/hours?user=…`), no client state needed.
 */
export async function HoursBankOverview({ groups }: { groups: HoursBankStoreGroup[] }) {
  const { dict, locale } = await getT();
  return (
    <div className="flex flex-col gap-lg">
      {groups.map((group) => (
        <section
          key={group.storeId}
          className="rounded-xl border border-outline-variant bg-surface overflow-hidden"
        >
          <header className="h-11 px-md flex items-center justify-between bg-surface-container-low border-b border-outline-variant">
            <span className="font-label-sm text-label-sm font-semibold uppercase text-on-surface-variant">
              {group.storeName}
            </span>
            <span className="font-label-sm text-label-sm text-on-surface-variant">
              {group.employees.length}
            </span>
          </header>
          {group.employees.length === 0 ? (
            <p className="px-md py-md font-body-md text-body-md text-on-surface-variant">
              {dict.hours.emptyOverview}
            </p>
          ) : (
            <div className="flex flex-col">
              {group.employees.map((employee) => (
                <Link
                  key={employee.userId}
                  href={`/hours?user=${employee.userId}`}
                  className="group w-full px-md py-sm flex items-center justify-between gap-md border-b border-outline-variant/30 last:border-b-0 hover:bg-surface-container-lowest transition-colors"
                >
                  <div className="flex items-center gap-md min-w-0">
                    <Avatar initials={employee.initials} size="sm" />
                    <div className="flex flex-col min-w-0">
                      <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
                        {employee.name}
                      </span>
                      <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
                        {dict.hours.contractSuffix(employee.weeklyContractHours)} ·{" "}
                        {dict.hours.weeksCounted(employee.weeksCounted)}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-sm flex-shrink-0">
                    <span
                      className={`font-label-md text-label-md font-semibold ${balanceToneClass(employee.balance)}`}
                    >
                      {formatSignedHours(employee.balance, locale)}
                    </span>
                    <Icon
                      name="chevron_right"
                      className="text-[18px] text-on-surface-variant opacity-50 group-hover:opacity-100 transition-opacity"
                    />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </section>
      ))}
    </div>
  );
}
