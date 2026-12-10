import type { BusLine } from "@/lib/network";

/**
 * Minutes restantes avant le dernier départ théorique du jour pour cette
 * ligne (peut être négatif si le service est déjà terminé). `null` si la
 * donnée est absente ou mal formée.
 */
export function minutesUntilLastDeparture(line: BusLine, now: Date = new Date()): number | null {
  const match = /^(\d{1,2}):(\d{2})/.exec(line.last_departure ?? "");
  if (!match) return null;
  const [, hStr, mStr] = match;
  const last = new Date(now);
  last.setHours(Number(hStr), Number(mStr), 0, 0);
  return Math.round((last.getTime() - now.getTime()) / 60000);
}
