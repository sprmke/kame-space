import { describe, expect, it } from 'vitest';

import { isMyOfferOpen } from './parkingOffer';

const open = {
  isPendingAcceptance: true,
  offerClosed: false,
  response: 'pending' as const,
  expired: false,
};

describe('isMyOfferOpen', () => {
  it('is open while the offer is pending and in time', () => {
    expect(isMyOfferOpen(open)).toBe(true);
  });

  it('is closed when the booking read says so, even if the status still reads pending', () => {
    expect(isMyOfferOpen({ ...open, offerClosed: true })).toBe(false);
  });

  it('is closed past the deadline', () => {
    expect(isMyOfferOpen({ ...open, expired: true })).toBe(false);
  });
});
