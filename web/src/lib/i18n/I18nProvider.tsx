"use client";

import { createContext, useContext, useMemo } from "react";

import { getDictionaryForLocale, type Dictionary } from "@/lib/i18n/get-dictionary";
import type { Locale } from "@/lib/i18n/locales";

interface I18nContextValue {
  locale: Locale;
  dict: Dictionary;
}

const I18nContext = createContext<I18nContextValue | null>(null);

/**
 * Takes the server-resolved `locale` (lib/i18n/server.ts::getT) and hands
 * `{ locale, dict }` down to Client Components via Context. Only `locale` (a
 * plain string) crosses the Server->Client boundary as a prop — the
 * dictionary itself has function-valued entries, which RSC can't serialize
 * across that boundary, so this Client Component resolves its own copy from
 * the same static dictionary module instead of receiving it from the server.
 */
export function I18nProvider({
  locale,
  children,
}: {
  locale: Locale;
  children: React.ReactNode;
}) {
  const dict = useMemo(() => getDictionaryForLocale(locale), [locale]);
  return <I18nContext.Provider value={{ locale, dict }}>{children}</I18nContext.Provider>;
}

function useI18nContext(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useTranslations/useLocale must be used within <I18nProvider>.");
  return ctx;
}

export function useTranslations(): Dictionary {
  return useI18nContext().dict;
}

export function useLocale(): Locale {
  return useI18nContext().locale;
}
