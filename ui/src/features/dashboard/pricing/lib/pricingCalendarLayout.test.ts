import { describe, expect, it } from 'vitest';

import {
  pricingCalendarFormGridClassName,
  pricingCalendarOutsideCellClassName,
  pricingCalendarWeekGapClassName,
} from './pricingCalendarLayout';

describe('pricingCalendarFormGridClassName', () => {
  it('uses a narrower rates column when compact chrome is on', () => {
    expect(pricingCalendarFormGridClassName(true)).toContain('minmax(12.5rem,16rem)');
    expect(pricingCalendarFormGridClassName(true)).not.toContain('340px');
  });

  it('uses the default rates column width when compact chrome is off', () => {
    expect(pricingCalendarFormGridClassName(false)).toContain('340px');
  });
});

describe('pricingCalendarWeekGapClassName', () => {
  it('tightens the gap below sm so seven day columns fit a phone', () => {
    expect(pricingCalendarWeekGapClassName(true)).toContain('gap-0.5');
  });
});

describe('pricingCalendarOutsideCellClassName', () => {
  it('only forces a square tile on desktop, so a tablet is not left with 100px cells', () => {
    const className = pricingCalendarOutsideCellClassName(true);
    expect(className).toContain('lg:aspect-square');
    expect(className).not.toContain('sm:aspect-square');
    expect(className).not.toMatch(/(^|\s)aspect-square(\s|$)/);
  });

  it('keeps adjacent-month pads quieter without cell opacity', () => {
    const className = pricingCalendarOutsideCellClassName(false);
    expect(className).toContain('bg-muted/25');
    expect(className).toContain('border-border/50');
    expect(className).not.toMatch(/opacity-\[/);
  });
});
