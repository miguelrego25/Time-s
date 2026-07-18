// Deliberately NOT "server-only": the dictionaries are pure static data (no
// cookies/Prisma), and I18nProvider.tsx (a Client Component) needs to resolve
// one from `locale` itself — a Dictionary's function-valued entries can't
// cross the Server->Client boundary as a prop (RSC only serializes plain
// data), so the client resolves its own copy from the same static module
// instead of receiving it from the server.
import en, { type Dictionary } from "@/lib/i18n/dictionaries/en";
import ptPT from "@/lib/i18n/dictionaries/pt-PT";
import type { Locale } from "@/lib/i18n/locales";

const dictionaries: Record<Locale, Dictionary> = {
  en,
  "pt-PT": ptPT,
};

export function getDictionaryForLocale(locale: Locale): Dictionary {
  return dictionaries[locale];
}

export type { Dictionary };
