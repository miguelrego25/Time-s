"use client";

import { useEffect, useState, useTransition, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { toast } from "sonner";

import { createStore, updateStore } from "@/app/actions";
import { Icon } from "@/components/ui/Icon";
import { useTranslations } from "@/lib/i18n/I18nProvider";
import type { StoreSummary } from "@/lib/types";

const fieldClasses =
  "w-full bg-surface border border-outline-variant rounded-lg px-3 py-2 text-on-surface font-body-md text-body-md focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:opacity-60 disabled:cursor-not-allowed";

interface StoreEditorDialogProps {
  /** null creates a new store; a StoreSummary edits it in place. */
  store: StoreSummary | null;
  onClose: () => void;
}

/**
 * Centered modal for creating or editing a store's name and operating hours.
 * Mirrors EmployeeEditorDialog: a portal form, Escape-to-close, optimism-free
 * (the page revalidates and the list re-renders with the saved row).
 */
export function StoreEditorDialog({ store, onClose }: StoreEditorDialogProps) {
  const dict = useTranslations();
  const isCreate = store === null;
  const [name, setName] = useState(store?.name ?? "");
  const [openTime, setOpenTime] = useState(store?.openTime ?? "06:00");
  const [closeTime, setCloseTime] = useState(store?.closeTime ?? "20:00");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isPending, onClose]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const result = isCreate
        ? await createStore({ name, openTime, closeTime })
        : await updateStore({ storeId: store.id, name, openTime, closeTime });
      if (result.ok) {
        toast.success(result.message);
        onClose();
      } else {
        setError(result.message);
        toast.error(result.message);
      }
    });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isPending) onClose();
      }}
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md flex flex-col rounded-xl border border-outline-variant bg-surface shadow-[0_16px_48px_-8px_rgba(0,0,0,0.28)] overflow-hidden"
      >
        <header className="flex-none px-4 py-3 border-b border-outline-variant bg-surface-container-low flex items-center gap-md">
          <div className="w-8 h-8 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center">
            <Icon name="storefront" className="text-[18px]" />
          </div>
          <span className="font-title-md text-title-md font-semibold text-on-surface truncate">
            {isCreate ? dict.stores.editor.newStoreTitle : dict.stores.editor.editTitle(store.name)}
          </span>
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            aria-label={dict.stores.editor.closeAria}
            className="ml-auto text-on-surface-variant hover:text-on-surface transition-colors rounded-full p-1 disabled:opacity-50"
          >
            <Icon name="close" className="text-[20px]" />
          </button>
        </header>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-md">
          <label className="flex flex-col gap-1">
            <span className="font-label-md text-label-md font-semibold text-on-surface">
              {dict.stores.editor.fields.name}
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={120}
              placeholder={dict.stores.editor.fields.namePlaceholder}
              className={fieldClasses}
            />
          </label>

          <div className="grid grid-cols-2 gap-md">
            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.stores.editor.fields.opens}
              </span>
              <input
                type="time"
                value={openTime}
                onChange={(e) => setOpenTime(e.target.value)}
                required
                className={fieldClasses}
              />
            </label>

            <label className="flex flex-col gap-1">
              <span className="font-label-md text-label-md font-semibold text-on-surface">
                {dict.stores.editor.fields.closes}
              </span>
              <input
                type="time"
                value={closeTime}
                onChange={(e) => setCloseTime(e.target.value)}
                required
                className={fieldClasses}
              />
            </label>
          </div>

          {isCreate && (
            <p className="font-label-sm text-label-sm text-on-surface-variant">
              {dict.stores.editor.createHelp}
            </p>
          )}

          {error && <span className="font-label-sm text-label-sm text-error">{error}</span>}
        </div>

        <footer className="flex-none px-4 py-3 border-t border-outline-variant bg-surface-container-low flex items-center justify-end gap-sm">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="px-3 py-1.5 rounded-lg font-label-md text-label-md text-on-surface-variant hover:bg-on-surface/5 transition-colors disabled:opacity-60"
          >
            {dict.stores.editor.cancel}
          </button>
          <button
            type="submit"
            disabled={isPending}
            className="flex items-center gap-sm px-4 py-1.5 rounded-lg bg-primary text-on-primary font-label-md text-label-md font-semibold hover:bg-primary/90 transition-colors shadow-[0_1px_3px_0_rgba(0,0,0,0.1)] disabled:opacity-60 disabled:pointer-events-none"
          >
            <Icon
              name={isPending ? "progress_activity" : "save"}
              className={`text-[16px] ${isPending ? "animate-spin" : ""}`}
            />
            {isPending
              ? dict.stores.editor.saving
              : isCreate
                ? dict.stores.editor.createStore
                : dict.stores.editor.saveChanges}
          </button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
