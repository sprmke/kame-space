/**
 * Range pricing facts for the date modal. Pure so the "what will this cost" line and the
 * "these nights already had different base rates" note are unit-tested, not eyeballed.
 */

/** Distinct base rates across the selected nights, ascending. */
export function distinctBaseRates(
  dates: Date[],
  baseRateForDate: (date: Date) => number
): number[] {
  const seen = new Set<number>();
  for (const date of dates) {
    const rate = baseRateForDate(date);
    if (Number.isFinite(rate)) seen.add(rate);
  }
  return [...seen].sort((a, b) => a - b);
}

/** `price × nights`, or null when the typed price is empty or invalid. */
export function rangeTotal(price: string | number, nights: number): number | null {
  const parsed = typeof price === 'number' ? price : Number(String(price).trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || nights <= 0) return null;
  return parsed * nights;
}
