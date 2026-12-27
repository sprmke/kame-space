import { describe, expect, it } from 'vitest';

import { DEFAULT_AZURE_NORTH_UNIT_TYPES } from '@/features/dashboard/bookings/lib/unitTypes';
import { unitTypeCapacityLine } from '@/features/dashboard/org/lib/unitTypeCapacity';

describe('unitTypeCapacityLine', () => {
  it('describes the Azure studio', () => {
    expect(unitTypeCapacityLine(DEFAULT_AZURE_NORTH_UNIT_TYPES[0]!)).toBe(
      'Up to 5 guests · 1 bedroom · 1 bathroom'
    );
  });

  it('uses singular words for one', () => {
    expect(unitTypeCapacityLine({ bedrooms: 2, bathrooms: 1, maxAdults: 1, maxChildren: 0 })).toBe(
      'Up to 1 guest · 2 bedrooms · 1 bathroom'
    );
  });
});
