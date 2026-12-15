import { describe, expect, it } from 'vitest';

import { isGuestStayGuideDto } from '@/features/guest/stay-guide/lib/stayGuidePayload';

const valid = {
  property: {
    slug: 'monaco-2604',
    name: 'Monaco 2604',
    brandColor: '#2daa97',
    logoUrl: null,
    locationLabel: 'Azure North',
    towerAndUnit: null,
    location: {},
    heroImageUrl: null,
    galleryImages: ['a.jpg'],
    images: ['a.jpg'],
  },
  booking: { guestName: 'Guest' },
  contact: {},
  host: {},
  sections: [],
};

describe('isGuestStayGuideDto', () => {
  it('accepts a full payload', () => {
    expect(isGuestStayGuideDto(valid)).toBe(true);
  });

  it('rejects the partial envelopes that used to crash the guest page', () => {
    expect(isGuestStayGuideDto({})).toBe(false);
    expect(isGuestStayGuideDto(undefined)).toBe(false);
    expect(isGuestStayGuideDto({ ...valid, property: {} })).toBe(false);
    expect(isGuestStayGuideDto({ ...valid, sections: undefined })).toBe(false);
  });
});
