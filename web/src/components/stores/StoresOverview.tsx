"use client";

import Link from "next/link";
import { useState } from "react";

import { StoreEditorDialog } from "@/components/stores/StoreEditorDialog";
import { Icon } from "@/components/ui/Icon";
import { formatMinutes12h, parseHHmm } from "@/lib/dates";
import { useLocale, useTranslations } from "@/lib/i18n/I18nProvider";
import type { Locale } from "@/lib/i18n/locales";
import type { StoreSummary } from "@/lib/types";

function hoursLabel(store: StoreSummary, locale: Locale): string {
  return `${formatMinutes12h(parseHHmm(store.openTime), locale)} – ${formatMinutes12h(parseHHmm(store.closeTime), locale)}`;
}

interface StoreRowProps {
  store: StoreSummary;
  onEdit: (store: StoreSummary) => void;
}

function StoreRow({ store, onEdit }: StoreRowProps) {
  const dict = useTranslations();
  const locale = useLocale();
  return (
    <div className="group w-full px-md py-sm flex items-center justify-between gap-md border-b border-outline-variant/30 last:border-b-0 hover:bg-surface-container-lowest transition-colors">
      <button
        type="button"
        onClick={() => onEdit(store)}
        className="flex items-center gap-md min-w-0 flex-1 text-left"
      >
        <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center border border-outline-variant flex-shrink-0">
          <Icon name="storefront" className="text-[20px]" />
        </div>
        <div className="flex flex-col min-w-0">
          <span className="font-label-md text-label-md font-semibold text-on-surface truncate">
            {store.name}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant truncate">
            {hoursLabel(store, locale)}
          </span>
        </div>
      </button>

      <div className="flex items-center gap-md flex-shrink-0">
        <div className="hidden sm:flex flex-col items-end">
          <span className="font-label-md text-label-md text-on-surface">
            {dict.stores.employeeCount(store.employeeCount)}
          </span>
          <span className="font-label-sm text-label-sm text-on-surface-variant mt-0.5">
            {dict.stores.managerCount(store.managerCount)}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Link
            href={`/employees?store=${store.id}`}
            title={dict.stores.viewRosterTitle}
            className="p-1.5 rounded-md text-on-surface-variant hover:bg-on-surface/5 hover:text-on-surface transition-colors"
          >
            <Icon name="group" className="text-[18px]" />
          </Link>
          <Link
            href={`/settings?store=${store.id}`}
            title={dict.stores.schedulingSettingsTitle}
            className="p-1.5 rounded-md text-on-surface-variant hover:bg-on-surface/5 hover:text-on-surface transition-colors"
          >
            <Icon name="tune" className="text-[18px]" />
          </Link>
        </div>
        <Icon
          name="edit"
          className="text-[18px] text-on-surface-variant opacity-0 group-hover:opacity-100 transition-opacity"
        />
      </div>
    </div>
  );
}

/** ADMIN-only Stores overview: every store, with a "New store" action and click-to-edit rows. */
export function StoresOverview({ stores }: { stores: StoreSummary[] }) {
  const dict = useTranslations();
  const [editing, setEditing] = useState<StoreSummary | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <>
      <div className="flex justify-end mb-md">
        <button
          type="button"
          onClick={() => setCreating(true)}
          className="flex items-center gap-sm px-4 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)]"
        >
          <Icon name="add" className="text-[18px]" />
          {dict.stores.newStore}
        </button>
      </div>

      {stores.length > 0 && (
        <section className="rounded-xl border border-outline-variant bg-surface overflow-hidden">
          <div className="flex flex-col">
            {stores.map((store) => (
              <StoreRow key={store.id} store={store} onEdit={setEditing} />
            ))}
          </div>
        </section>
      )}

      {editing && (
        <StoreEditorDialog key={editing.id} store={editing} onClose={() => setEditing(null)} />
      )}
      {creating && <StoreEditorDialog store={null} onClose={() => setCreating(false)} />}
    </>
  );
}
