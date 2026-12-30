import { describe, expect, it } from 'vitest';

import { isOfferClosed } from './parkingOffer';

const open = {
  closedByBooking: false,
  isPendingAcceptance: true,
  response: 'pending' as const,
  expired: false,
};

describe('isOfferClosed', () => {
  it('stays open while the offer is pending and in time', () => {
    expect(isOfferClosed(open)).toBe(false);
  });

  it.each([
    ['the booking read says so', { closedByBooking: true }],
    ['the deadline passes on an open page', { expired: true }],
    ['the status refreshes to declined first', { response: 'declined' as const }],
    ['the status refreshes to expired first', { response: 'expired' as const }],
  ])('closes when %s', (_name, change) => {
    expect(isOfferClosed({ ...open, ...change })).toBe(true);
  });

  it('leaves a claimed offer open for the booking refetch', () => {
    expect(isOfferClosed({ ...open, response: 'claimed' })).toBe(false);
  });
});
