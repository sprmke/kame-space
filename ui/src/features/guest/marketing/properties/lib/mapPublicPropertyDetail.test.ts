import { describe, expect, it } from 'vitest';

import {
  mapApiPropertyToResolved,
  mapMockPropertyToResolved,
  mapBasicMockToResolved,
  DEFAULT_ORG_LOGO_URL,
} from '@/features/guest/marketing/properties/lib/mapPublicPropertyDetail';
import type { PublicPropertyDetailDto } from '@/features/guest/marketing/properties/types/publicProperty';

describe('mapApiPropertyToResolved', () => {
  it('mapApiPropertyToResolved is exported', () => {
    expect(typeof mapApiPropertyToResolved).toBe('function');
  });

  const dto = (beds: unknown) =>
    ({
      id: 'p1',
      slug: 'monaco-1204',
      name: 'Monaco 1204',
      type: 'condo',
      description: null,
      locationLabel: 'San Fernando, Pampanga',
      address: '',
      city: 'San Fernando',
      province: 'Pampanga',
      country: 'Philippines',
      zipCode: null,
      latitude: null,
      longitude: null,
      placeId: null,
      residenceName: null,
      tower: null,
      unitNumber: null,
      towerAndUnit: null,
      floors: 1,
      bedrooms: 1,
      bathrooms: 1,
      beds,
      maxGuests: 5,
      maxAdults: 4,
      maxChildren: 1,
      checkInTime: '14:00',
      checkOutTime: '12:00',
      selfCheckIn: false,
      amenities: [],
      media: [],
      images: [],
      houseRules: [],
      reviewCount: 0,
      guestReviews: [],
      pricing: { weekdayNightlyRate: 2799, weekendNightlyRate: 2999, currency: 'PHP' },
      host: { unitName: '', organizationName: 'Org', organizationSlug: 'org', brandColor: '' },
    }) as unknown as PublicPropertyDetailDto;

  it('summarizes beds for the listing page', () => {
    const resolved = mapApiPropertyToResolved(
      dto([
        { type: 'sofa_bed', count: 1 },
        { type: 'queen', count: 1 },
      ])
    );
    expect(resolved.bedSummary).toBe('1 queen bed · 1 sofa bed');
  });

  it('leaves the summary empty when beds are not set or the field is missing', () => {
    expect(mapApiPropertyToResolved(dto(null)).bedSummary).toBe('');
    expect(mapApiPropertyToResolved(dto(undefined)).bedSummary).toBe('');
  });
});

describe('mapMockPropertyToResolved', () => {
  it('mapMockPropertyToResolved is exported', () => {
    expect(typeof mapMockPropertyToResolved).toBe('function');
  });
});

describe('mapBasicMockToResolved', () => {
  it('mapBasicMockToResolved is exported', () => {
    expect(typeof mapBasicMockToResolved).toBe('function');
  });
});

describe('DEFAULT_ORG_LOGO_URL', () => {
  it('is defined', () => {
    expect(DEFAULT_ORG_LOGO_URL).toBeDefined();
  });
});
