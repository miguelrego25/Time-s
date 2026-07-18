import Link from "next/link";

import { balanceToneClass } from "@/components/hours/balance-tone";
import { Avatar } from "@/components/ui/Avatar";
import { Icon } from "@/components/ui/Icon";
import { formatHours, formatSignedHours } from "@/lib/hours-view";
import { getT } from "@/lib/i18n/server";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { Locale } from "@/lib/i18n/locales";
import type { HoursBankDetail, HoursBankWeek } from "@/lib/types";

/**
 * One user's hours bank: accumulated totals plus the per-week ledger. Server
 * Component. `backHref` is set for manager/admin drill-downs (back to the
 * overview) and absent on the employee's own view.
 */
export async function HoursBankDetailView({
  detail,
  backHref,
}: {
  detail: HoursBankDetail;
  backHref?: string;
}) {
  const { dict, locale } = await getT();
  return (
    <div className="flex flex-col gap-lg">
      {backHref && (
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 self-start font-label-md text-label-md text-primary hover:underline"
        >
          <Icon name="arrow_back" className="text-[18px]" />
          {dict.hours.allEmployeesLink}
        </Link>
      )}

      <div className="flex items-center gap-md">
        <Avatar initials={detail.initials} />
        <div className="flex flex-col min-w-0">
          <span className="font-headline-sm text-headline-sm font-semibold text-on-surface truncate">
            {detail.name}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant">
            {detail.storeName ?? dict.hours.noHomeStore} ·{" "}
            {dict.hours.contractSuffix(detail.weeklyContractHours)}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-md">
        <SummaryTile
          label={dict.hours.balance}
          value={formatSignedHours(detail.balance, locale)}
          valueClass={balanceToneClass(detail.balance)}
          hint={dict.hours.overWeeks(detail.weeksCounted)}
        />
        <SummaryTile
          label={dict.hours.worked}
          value={formatHours(detail.workedHours, locale)}
          hint={dict.hours.inPublishedWeeks}
        />
        <SummaryTile
          label={dict.hours.contracted}
          value={formatHours(detail.expectedHours, locale)}
          hint={dict.hours.owedAcrossWeeks}
        />
      </div>

      {detail.weeks.length === 0 ? (
        <EmptyLedger dict={dict} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-outline-variant bg-surface">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-surface-container-low border-b border-outline-variant">
                <HeaderCell>{dict.hours.weekColumn}</HeaderCell>
                <HeaderCell align="right">{dict.hours.worked}</HeaderCell>
                <HeaderCell align="right">{dict.hours.contracted}</HeaderCell>
                <HeaderCell align="right">{dict.hours.balance}</HeaderCell>
              </tr>
            </thead>
            <tbody>
              {detail.weeks.map((week) => (
                <WeekRow
                  key={week.weekParam}
                  week={week}
                  homeStoreId={detail.homeStoreId}
                  dict={dict}
                  locale={locale}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="font-label-sm text-label-sm text-on-surface-variant max-w-xl">
        {dict.hours.footnote}
      </p>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  hint,
  valueClass = "text-on-surface",
}: {
  label: string;
  value: string;
  hint: string;
  valueClass?: string;
}) {
  return (
    <div className="rounded-xl border border-outline-variant bg-surface px-md py-sm flex flex-col gap-1">
      <span className="font-label-sm text-label-sm font-semibold uppercase text-on-surface-variant">
        {label}
      </span>
      <span className={`font-headline-sm text-headline-sm font-bold ${valueClass}`}>{value}</span>
      <span className="font-label-sm text-label-sm text-on-surface-variant">{hint}</span>
    </div>
  );
}

function HeaderCell({
  children,
  align = "left",
}: {
  children: React.ReactNode;
  align?: "left" | "right";
}) {
  return (
    <th
      className={`px-md py-sm font-label-sm text-label-sm font-semibold uppercase text-on-surface-variant ${align === "right" ? "text-right" : ""}`}
    >
      {children}
    </th>
  );
}

function WeekRow({
  week,
  homeStoreId,
  dict,
  locale,
}: {
  week: HoursBankWeek;
  homeStoreId: string | null;
  dict: Dictionary;
  locale: Locale;
}) {
  // Deep-link into the Schedule Builder for that week; resolveViewStoreId
  // pins non-admins to their own store regardless of the store param.
  const params = new URLSearchParams({ week: week.weekParam });
  if (homeStoreId) params.set("store", homeStoreId);

  return (
    <tr className="border-b border-outline-variant/30 last:border-b-0">
      <td className="px-md py-sm">
        <div className="flex items-center gap-sm">
          <Link
            href={`/?${params.toString()}`}
            className="font-label-md text-label-md text-on-surface hover:text-primary hover:underline"
          >
            {week.weekLabel}
          </Link>
          {week.inProgress && (
            <span className="px-2 py-0.5 rounded-md border border-outline-variant/50 bg-surface-variant text-on-surface-variant font-label-sm text-label-sm">
              {dict.hours.inProgress}
            </span>
          )}
        </div>
      </td>
      <NumberCell>{formatHours(week.workedHours, locale)}</NumberCell>
      <NumberCell>{formatHours(week.expectedHours, locale)}</NumberCell>
      <NumberCell
        className={`font-semibold ${week.inProgress ? "text-on-surface-variant" : balanceToneClass(week.delta)}`}
      >
        {formatSignedHours(week.delta, locale)}
      </NumberCell>
    </tr>
  );
}

function NumberCell({
  children,
  className = "text-on-surface",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <td className={`px-md py-sm text-right font-label-md text-label-md ${className}`}>
      {children}
    </td>
  );
}

function EmptyLedger({ dict }: { dict: Dictionary }) {
  return (
    <div className="flex flex-col items-center justify-center gap-sm py-xl text-center rounded-xl border border-outline-variant bg-surface">
      <div className="w-14 h-14 rounded-full bg-surface-variant flex items-center justify-center">
        <Icon name="hourglass_empty" className="text-[28px] text-on-surface-variant" />
      </div>
      <span className="font-label-md text-label-md font-semibold text-on-surface">
        {dict.hours.emptyLedger.heading}
      </span>
      <span className="font-body-md text-body-md text-on-surface-variant max-w-sm">
        {dict.hours.emptyLedger.body}
      </span>
    </div>
  );
}
