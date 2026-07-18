import "server-only";

import { cookies } from "next/headers";

import { getCurrentUser } from "@/lib/auth";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale, type Locale } from "@/lib/i18n/locales";

/**
 * Resolves the display locale for the current request: an explicit cookie
 * (set by the language switcher) wins; otherwise the signed-in user's saved
 * preference; otherwise the default. Never writes the cookie itself — Next.js
 * only allows cookie writes from Server Actions/Route Handlers, and a plain
 * read here keeps this safely callable from Server Components too.
 */
export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;

  const user = await getCurrentUser();
  if (user && isLocale(user.locale)) return user.locale;

  return DEFAULT_LOCALE;
}
