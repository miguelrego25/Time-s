/**
 * Small pure helpers for rendering person names. Shared so the roster screen
 * and the schedule view derive avatar initials identically.
 */

/** First + last initial, uppercased, e.g. "Ana Lima" → "AL". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/);
  const first = words[0]?.[0] ?? "?";
  const last = words.length > 1 ? words[words.length - 1][0] : "";
  return `${first}${last}`.toUpperCase();
}
