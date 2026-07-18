/**
 * Supported display languages (PRD-scoped to English + Português de Portugal
 * for now). No URL prefix — locale is a display preference, not a route (see
 * lib/i18n/get-locale.ts for how it's resolved).
 */

export const SUPPORTED_LOCALES = ["en", "pt-PT"] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

/** Business is Portuguese; English is the alternative, not the fallback-of-last-resort. */
export const DEFAULT_LOCALE: Locale = "pt-PT";

export const LOCALE_COOKIE = "NEXT_LOCALE";

export function isLocale(value: string | null | undefined): value is Locale {
  return !!value && (SUPPORTED_LOCALES as readonly string[]).includes(value);
}
