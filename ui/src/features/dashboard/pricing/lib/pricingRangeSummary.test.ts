import { describe, expect, it } from 'vitest';

import {
  distinctBaseRates,
  rangeTotal,
} from '@/features/dashboard/pricing/lib/pricingRangeSummary';

describe('distinctBaseRates', () => {
  it('collapses repeated weekday rates', () => {
    const rates = [3500, 3500];
    expect(
      distinctBaseRates(
        [new Date(2026, 11, 9), new Date(2026, 11, 10)],
        (d) => rates[d.getDate() - 9]!
      )
    ).toEqual([3500]);
  });

  it('reports both rates for a mixed weekday + weekend range, ascending', () => {
    const map: Record<number, number> = { 10: 4000, 11: 3500 };
    const dates = [new Date(2026, 11, 10), new Date(2026, 11, 11)];
    expect(distinctBaseRates(dates, (d) => map[d.getDate()]!)).toEqual([3500, 4000]);
  });

  it('ignores non-finite rates', () => {
    expect(distinctBaseRates([new Date(2026, 11, 9)], () => Number.NaN)).toEqual([]);
  });

  it('returns nothing for an empty selection', () => {
    expect(distinctBaseRates([], () => 3500)).toEqual([]);
  });
});

describe('rangeTotal', () => {
  it('multiplies the typed price by the nights', () => {
    expect(rangeTotal('4500', 2)).toBe(9000);
    expect(rangeTotal(3500, 3)).toBe(10500);
  });

  it('returns null for an empty, zero or negative price', () => {
    expect(rangeTotal('', 2)).toBeNull();
    expect(rangeTotal('0', 2)).toBeNull();
    expect(rangeTotal('-100', 2)).toBeNull();
  });

  it('returns null when there are no nights', () => {
    expect(rangeTotal('4500', 0)).toBeNull();
  });
});
