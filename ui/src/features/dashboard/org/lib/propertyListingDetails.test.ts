import { describe, expect, it } from 'vitest';

import {
  bedSummaryLabel,
  bedsSleepCapacity,
  listedOnCalendarChannelLabels,
  listedOnHasCalendarChannel,
  normalizeBeds,
  normalizeListedOn,
  suggestedBedsForUnit,
  validateBeds,
  validateListedOn,
} from '@/features/dashboard/org/lib/propertyListingDetails';

describe('normalizeListedOn', () => {
  it('keeps null for never asked and [] for nowhere yet', () => {
    expect(normalizeListedOn(undefined)).toBeNull();
    expect(normalizeListedOn(null)).toBeNull();
    expect(normalizeListedOn([])).toEqual([]);
  });

  it('drops unknown ids, dedupes and sorts canonically', () => {
    expect(normalizeListedOn(['facebook', 'airbnb', 'vrbo', 'airbnb'])).toEqual([
      'airbnb',
      'facebook',
    ]);
  });
});

describe('validateListedOn', () => {
  it('accepts null, empty and known ids', () => {
    expect(validateListedOn(null)).toBeNull();
    expect(validateListedOn([])).toBeNull();
    expect(validateListedOn(['airbnb', 'booking'])).toBeNull();
  });

  it('rejects non-lists, unknown ids and duplicates', () => {
    expect(validateListedOn('airbnb')).not.toBeNull();
    expect(validateListedOn(['vrbo'])).not.toBeNull();
    expect(validateListedOn(['airbnb', 'airbnb'])).not.toBeNull();
  });
});

describe('calendar channels', () => {
  it('treats Facebook as not a calendar channel', () => {
    expect(listedOnHasCalendarChannel(['facebook'])).toBe(false);
    expect(listedOnHasCalendarChannel([])).toBe(false);
    expect(listedOnHasCalendarChannel(null)).toBe(false);
    expect(listedOnHasCalendarChannel(['facebook', 'agoda'])).toBe(true);
  });

  it('lists calendar channel labels in order', () => {
    expect(listedOnCalendarChannelLabels(['booking', 'facebook', 'airbnb'])).toEqual([
      'Airbnb',
      'Booking.com',
    ]);
  });
});

describe('normalizeBeds', () => {
  it('returns null when not set or empty after cleanup', () => {
    expect(normalizeBeds(undefined)).toBeNull();
    expect(normalizeBeds([])).toBeNull();
    expect(normalizeBeds([{ type: 'queen', count: 0 }])).toBeNull();
  });

  it('merges duplicates, drops bad entries, caps counts and orders by type', () => {
    expect(
      normalizeBeds([
        { type: 'sofa_bed', count: 1 },
        { type: 'queen', count: 1 },
        { type: 'queen', count: 2 },
        { type: 'hammock', count: 1 },
        { type: 'single', count: 40 },
        'queen',
      ])
    ).toEqual([
      { type: 'single', count: 10 },
      { type: 'queen', count: 3 },
      { type: 'sofa_bed', count: 1 },
    ]);
  });
});

describe('validateBeds', () => {
  it('accepts null and a normal setup', () => {
    expect(validateBeds(null)).toBeNull();
    expect(
      validateBeds([
        { type: 'queen', count: 1 },
        { type: 'sofa_bed', count: 1 },
      ])
    ).toBeNull();
  });

  it('rejects unknown types, duplicates, bad counts and big totals', () => {
    expect(validateBeds([{ type: 'hammock', count: 1 }])).not.toBeNull();
    expect(
      validateBeds([
        { type: 'queen', count: 1 },
        { type: 'queen', count: 1 },
      ])
    ).not.toBeNull();
    expect(validateBeds([{ type: 'queen', count: 0 }])).not.toBeNull();
    expect(validateBeds([{ type: 'queen', count: 1.5 }])).not.toBeNull();
    expect(validateBeds([{ type: 'queen', count: 11 }])).not.toBeNull();
    expect(
      validateBeds([
        { type: 'single', count: 10 },
        { type: 'double', count: 10 },
        { type: 'queen', count: 10 },
        { type: 'king', count: 1 },
      ])
    ).not.toBeNull();
    expect(validateBeds({})).not.toBeNull();
  });
});

describe('suggestedBedsForUnit', () => {
  it('suggests by unit type, then by bedrooms', () => {
    expect(suggestedBedsForUnit({ unitTypeId: 'studio' })).toEqual([{ type: 'double', count: 1 }]);
    expect(suggestedBedsForUnit({ unitTypeId: '1br' })).toEqual([
      { type: 'queen', count: 1 },
      { type: 'sofa_bed', count: 1 },
    ]);
    expect(suggestedBedsForUnit({ unitTypeId: '2br' })).toEqual([
      { type: 'single', count: 2 },
      { type: 'queen', count: 1 },
    ]);
    expect(suggestedBedsForUnit({ unitTypeId: 'standard', bedrooms: 3 })).toEqual([
      { type: 'queen', count: 3 },
    ]);
  });

  it('always returns beds that pass validation', () => {
    for (const unitTypeId of ['studio', '1br', '2br', 'standard', '', null]) {
      for (const bedrooms of [0, 1, 2, 5, 20]) {
        expect(validateBeds(suggestedBedsForUnit({ unitTypeId, bedrooms }))).toBeNull();
      }
    }
  });
});

describe('labels and capacity', () => {
  it('summarizes beds with singular and plural labels', () => {
    expect(
      bedSummaryLabel([
        { type: 'queen', count: 1 },
        { type: 'single', count: 2 },
      ])
    ).toBe('1 queen bed · 2 single beds');
    expect(bedSummaryLabel([{ type: 'floor_mattress', count: 2 }])).toBe('2 floor mattresses');
    expect(bedSummaryLabel(null)).toBe('');
  });

  it('estimates how many people the beds sleep', () => {
    expect(
      bedsSleepCapacity([
        { type: 'queen', count: 1 },
        { type: 'sofa_bed', count: 1 },
        { type: 'floor_mattress', count: 1 },
      ])
    ).toBe(5);
    expect(bedsSleepCapacity(null)).toBe(0);
  });
});
