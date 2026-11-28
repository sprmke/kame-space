import { describe, expect, it } from 'vitest';

import { guestTripMascotPose } from '@/features/guest/trip/lib/guestTripMascot';
import type { GuestTripPhase } from '@/features/guest/trip/lib/guestTripPhase';

describe('guestTripMascotPose', () => {
  it('keeps the pending-review card free of a celebration pose', () => {
    expect(guestTripMascotPose('requested')).toBeNull();
    expect(guestTripMascotPose('cancelled')).toBeNull();
  });

  it('maps live phases to distinct library poses', () => {
    const cases: Array<[GuestTripPhase, string]> = [
      ['confirmed', 'booking-confirmed'],
      ['arriving', 'booking-confirmed'],
      ['arrival_day', 'room-key'],
      ['staying', 'arrival'],
      ['checkout_day', 'travel-dates'],
      ['checked_out', 'travel-dates'],
      ['refund_pending', 'voucher'],
      ['completed', 'action-success'],
    ];
    for (const [phase, pose] of cases) {
      expect(guestTripMascotPose(phase)).toBe(pose);
    }
  });
});
