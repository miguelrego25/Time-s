/**
 * Shared color mapping for hours-bank amounts: positive balance = hours the
 * company owes the employee (tertiary accent), negative = hours the employee
 * owes (error red), zero = settled (muted).
 */
export function balanceToneClass(hours: number): string {
  if (hours > 0) return "text-tertiary";
  if (hours < 0) return "text-error";
  return "text-on-surface-variant";
}
