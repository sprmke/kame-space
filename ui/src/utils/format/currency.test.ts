import { describe, expect, it } from 'vitest';

import { formatMoney, formatMoneyCompact, formatMoneyPill } from '@/utils/format/currency';

describe('formatMoney', () => {
  it('returns dash for empty values', () => {
    expect(formatMoney(null)).toBe('-');
    expect(formatMoney(undefined)).toBe('-');
    expect(formatMoney('')).toBe('-');
  });

  it('formats numeric and string amounts as PHP', () => {
    expect(formatMoney(1500)).toMatch(/1,500\.00/);
    expect(formatMoney('2500.5')).toMatch(/2,500\.50/);
  });

  it('returns dash for NaN', () => {
    expect(formatMoney('not-a-number')).toBe('-');
  });
});

describe('formatMoneyCompact', () => {
  it('formats whole pesos without decimals', () => {
    expect(formatMoneyCompact(1500)).toMatch(/1,500/);
    expect(formatMoneyCompact(1500)).not.toMatch(/\.00/);
  });
});

describe('formatMoneyPill', () => {
  it('uses a short k label without the peso sign', () => {
    expect(formatMoneyPill(5600)).toBe('5.6k');
    expect(formatMoneyPill(2400)).toBe('2.4k');
    expect(formatMoneyPill(10000)).toBe('10k');
    expect(formatMoneyPill(2000)).toBe('2k');
  });

  it('keeps small amounts as whole pesos', () => {
    expect(formatMoneyPill(0)).toBe('0');
    expect(formatMoneyPill(950)).toBe('950');
  });

  it('returns dash for empty values', () => {
    expect(formatMoneyPill(null)).toBe('-');
    expect(formatMoneyPill(undefined)).toBe('-');
  });
});
