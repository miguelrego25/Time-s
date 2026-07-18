"use client";

import { useTransition } from "react";

import { setLocale } from "@/lib/i18n/actions";
import { useLocale, useTranslations } from "@/lib/i18n/I18nProvider";
import { SUPPORTED_LOCALES, type Locale } from "@/lib/i18n/locales";

/**
 * A personal display preference, not store config — lives in the nav shells
 * (SideNavBar / MobileTopNavBar), not the Settings screen. `setLocale` sets
 * the cookie and, if signed in, `User.locale`, then `revalidatePath`s — no
 * manual router refresh needed.
 */
export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const locale = useLocale();
  const dict = useTranslations();
  const [isPending, startTransition] = useTransition();

  function choose(next: Locale) {
    if (next === locale || isPending) return;
    startTransition(() => {
      setLocale(next);
    });
  }

  const labelFor = (l: Locale) => (l === "en" ? dict.languageSwitcher.en : dict.languageSwitcher.ptPT);

  return (
    <div
      role="group"
      aria-label={dict.languageSwitcher.label}
      className={`inline-flex items-center rounded-lg border border-outline-variant bg-surface-container-low p-0.5 ${
        compact ? "text-[11px]" : "font-label-sm text-label-sm"
      }`}
    >
      {SUPPORTED_LOCALES.map((l) => (
        <button
          key={l}
          type="button"
          disabled={isPending}
          aria-pressed={l === locale}
          onClick={() => choose(l)}
          className={`px-2 py-1 rounded-md transition-colors disabled:opacity-60 ${
            l === locale
              ? "bg-primary text-on-primary font-semibold"
              : "text-on-surface-variant hover:bg-surface-variant"
          }`}
        >
          {labelFor(l)}
        </button>
      ))}
    </div>
  );
}
