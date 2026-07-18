import { formatHours } from "@/lib/hours-view";
import { formatShiftRange, formatTime12h } from "@/lib/dates";
import type { Dictionary } from "@/lib/i18n/get-dictionary";
import type { Locale } from "@/lib/i18n/locales";
import type { ConflictI18n } from "@/lib/types";

/**
 * Translates the locale-neutral `ConflictI18n` payload (produced by the
 * shared validator, lib/engine/validation.ts, and by lib/shift-limits.ts's
 * merge in lib/schedule-view.ts) into display text, formatting the embedded
 * times/hours in the viewer's own locale. Kept outside engine/ so the
 * validator itself stays pure/locale-free (PROJECT_ENGINE.md).
 */
export function translateConflict(entry: ConflictI18n, t: { locale: Locale; dict: Dictionary }): string {
  const { locale, dict } = t;
  switch (entry.key) {
    case "overlap":
      return dict.conflicts.overlap(
        formatShiftRange(entry.otherStart, entry.otherEnd, locale),
        entry.elsewhere,
      );
    case "unavailable": {
      const typeLabels: Record<string, string> = dict.availability.typeLabels;
      const reason = typeLabels[entry.constraintType] ?? entry.constraintType.toLowerCase().replace(/_/g, " ");
      return dict.conflicts.unavailable(reason);
    }
    case "rank2Alone":
      return dict.conflicts.rank2Alone(formatTime12h(entry.from, locale));
    case "overtimeWeekly":
      return dict.conflicts.overtimeWeekly(formatHours(entry.workedHours, locale), entry.contract);
    case "overtimeDaily":
      return dict.conflicts.overtimeDaily(formatHours(entry.workedHours, locale), entry.max);
    case "tooManyShifts":
      return dict.conflicts.tooManyShifts(entry.count, entry.max);
  }
}
