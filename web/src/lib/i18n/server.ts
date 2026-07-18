import "server-only";
import { cache } from "react";

import { getDictionaryForLocale, type Dictionary } from "@/lib/i18n/get-dictionary";
import { getLocale } from "@/lib/i18n/get-locale";
import type { Locale } from "@/lib/i18n/locales";

export interface T {
  locale: Locale;
  dict: Dictionary;
}

/**
 * Single entry point for Server Components/Server Actions: `const { locale,
 * dict } = await getT()`. Wrapped in React `cache()` so every caller in one
 * request shares a single `getCurrentUser()`/cookie read (same pattern as
 * `lib/auth.ts::getCurrentUser`, itself cache()-wrapped).
 */
export const getT = cache(async (): Promise<T> => {
  const locale = await getLocale();
  return { locale, dict: getDictionaryForLocale(locale) };
});
