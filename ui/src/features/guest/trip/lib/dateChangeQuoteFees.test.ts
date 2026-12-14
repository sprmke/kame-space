import { describe, expect, it } from 'vitest';

import { buildCancellationPreset } from '@/features/dashboard/org/lib/cancellationPolicy';
import { computeDateChangeQuote } from '@/features/guest/trip/lib/dateChangeQuote';

const input = (booking: Record<string, unknown> = {}) => ({
  policy: buildCancellationPreset('moderate', { remedy: 'reschedule' }),
  booking: {
    bookingRate: 10000,
    downPayment: 2000,
    guestBalancePaid: 0,
    securityDeposit: 0,
    checkInDate: '2027-02-04',
    checkOutDate: '2027-02-08',
    status: 'PENDING_REVIEW',
    externalSource: null,
    guestDateChangeCount: 0,
    ...booking,
  },
  checkInTime: '14:00',
  evaluatedAt: '2027-01-25T06:00:00.000Z',
  newCheckInDate: '2027-03-10',
  newCheckOutDate: '2027-03-14',
  newStayTotalPhp: 8000,
});

describe('date change quote fees', () => {
  it('does not carry paid pet and additional fees, and charges them again', () => {
    const quote = computeDateChangeQuote(
      input({ guestBalancePaid: 1100, petFee: 300, hasPets: true, additionalFee: 200 })
    );
    expect(quote.feesNotCarriedPhp).toBe(500);
    expect(quote.carriedPhp).toBe(2600);
    expect(quote.newBalancePhp).toBe(5900);
  });

  it('does not read the security deposit as a paid fee', () => {
    const quote = computeDateChangeQuote(
      input({ securityDeposit: 1000, guestBalancePaid: 1000, petFee: 300, hasPets: true })
    );
    expect(quote.feesNotCarriedPhp).toBe(0);
    expect(quote.carriedPhp).toBe(2000);
  });

  it('does not carry parking paid inside the down payment', () => {
    const quote = computeDateChangeQuote(input({ parkingFeeInDownPayment: 500 }));
    expect(quote.parkingNotCarriedPhp).toBe(500);
    expect(quote.carriedPhp).toBe(1500);
  });
});

describe('date change quote flat fee and window', () => {
  const flat = (rescheduleFeePhp: number, rescheduleWindowDays = 180) => ({
    policy: buildCancellationPreset('moderate', {
      remedy: 'reschedule',
      rescheduleFeePhp,
      rescheduleWindowDays,
    }),
  });

  it('adds the flat fee to the fee and the balance', () => {
    const quote = computeDateChangeQuote({ ...input(), ...flat(500) });
    expect(quote.flatFeePhp).toBe(500);
    expect(quote.feePhp).toBe(500);
    expect(quote.carriedPhp).toBe(2000);
    expect(quote.newBalancePhp).toBe(6500);
    expect(quote.appliedRule?.label).toBe('Reschedule fee');
  });

  it('has no flat fee by default', () => {
    expect(computeDateChangeQuote(input()).flatFeePhp).toBe(0);
  });

  it('allows any new check-in when the window is no limit', () => {
    const far = {
      ...input(),
      ...flat(0, 0),
      newCheckInDate: '2029-03-10',
      newCheckOutDate: '2029-03-14',
    };
    const quote = computeDateChangeQuote(far);
    expect(quote.allowed).toBe(true);
    expect(quote.windowEndYmd).toBeNull();
  });

  it('blocks a check-in past a 1 month window', () => {
    const quote = computeDateChangeQuote({ ...input(), ...flat(0, 30) });
    expect(quote.blockReason).toBe('outside_window');
  });
});
