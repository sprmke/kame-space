import { describe, expect, it } from 'vitest';

import * as clientPolicy from '@/features/dashboard/org/lib/cancellationPolicy';
import * as client from '@/features/guest/trip/lib/dateChangeQuote';
import * as serverPolicy from '../../../../../../supabase/functions/_shared/cancellationPolicy';
import * as server from '../../../../../../supabase/functions/_shared/dateChangeQuote';

const BOOKING = {
  bookingRate: 10000,
  downPayment: 2000,
  guestBalancePaid: 0,
  securityDeposit: 0,
  checkInDate: '2027-02-04',
  checkOutDate: '2027-02-08',
  status: 'PENDING_REVIEW',
  externalSource: null,
  guestDateChangeCount: 0,
};

type Fixture = {
  policy: 'moderate' | 'firm' | 'non_refundable';
  evaluatedAt: string;
  newStayTotalPhp: number;
  downPayment?: number;
  carryPercentOverride?: number | null;
  extra?: Record<string, unknown>;
};

const CASES: Fixture[] = [
  { policy: 'moderate', evaluatedAt: '2027-01-25T06:00:00.000Z', newStayTotalPhp: 8000 },
  { policy: 'moderate', evaluatedAt: '2027-01-25T06:00:00.000Z', newStayTotalPhp: 12000 },
  { policy: 'firm', evaluatedAt: '2027-01-25T06:00:00.000Z', newStayTotalPhp: 12000 },
  { policy: 'firm', evaluatedAt: '2027-01-15T06:00:00.000Z', newStayTotalPhp: 12000 },
  { policy: 'moderate', evaluatedAt: '2027-02-02T06:00:00.000Z', newStayTotalPhp: 12000 },
  { policy: 'moderate', evaluatedAt: '2026-12-06T06:00:00.000Z', newStayTotalPhp: 8000 },
  { policy: 'moderate', evaluatedAt: '2027-01-25T06:00:00.000Z', newStayTotalPhp: 8000, downPayment: 10000 },
  { policy: 'non_refundable', evaluatedAt: '2027-01-25T06:00:00.000Z', newStayTotalPhp: 12000 },
  {
    policy: 'moderate',
    evaluatedAt: '2027-01-25T06:00:00.000Z',
    newStayTotalPhp: 8000,
    extra: {
      guestBalancePaid: 1100,
      petFee: 300,
      hasPets: true,
      additionalFee: 200,
      parkingFeeInDownPayment: 400,
    },
  },
  {
    policy: 'moderate',
    evaluatedAt: '2027-01-25T06:00:00.000Z',
    newStayTotalPhp: 8000,
    downPayment: 10000,
    extra: { voucherDiscountPhp: 1000 },
  },
  {
    policy: 'firm',
    evaluatedAt: '2027-01-25T06:00:00.000Z',
    newStayTotalPhp: 8000,
    downPayment: 10000,
    carryPercentOverride: 100,
    extra: { voucherPercent: 10 },
  },
];

function buildInput(
  fixture: Fixture,
  policy: typeof clientPolicy | typeof serverPolicy
) {
  return {
    policy: policy.buildCancellationPreset(fixture.policy, { remedy: 'reschedule' }),
    booking: {
      ...BOOKING,
      downPayment: fixture.downPayment ?? BOOKING.downPayment,
      ...fixture.extra,
    },
    checkInTime: '14:00',
    evaluatedAt: fixture.evaluatedAt,
    carryPercentOverride: fixture.carryPercentOverride,
    newCheckInDate: '2027-03-10',
    newCheckOutDate: '2027-03-14',
    newStayTotalPhp: fixture.newStayTotalPhp,
  };
}

describe('date change quote client/server parity', () => {
  it('returns the same quote for every fixture', () => {
    for (const fixture of CASES) {
      const clientQuote = client.computeDateChangeQuote(buildInput(fixture, clientPolicy));
      const serverQuote = server.computeDateChangeQuote(buildInput(fixture, serverPolicy));
      expect(clientQuote).toEqual(serverQuote);
      if (fixture.carryPercentOverride != null) {
        expect(clientQuote.carryPercent).toBe(fixture.carryPercentOverride);
        expect(serverQuote.carryPercent).toBe(fixture.carryPercentOverride);
      }
    }
  });

  it('keeps the acknowledged 100% carry override on the firm-policy fixture', () => {
    const fixture = CASES.find((row) => row.policy === 'firm' && row.carryPercentOverride === 100)!;
    for (const [policy, module] of [
      [clientPolicy, client],
      [serverPolicy, server],
    ] as const) {
      const quote = module.computeDateChangeQuote(buildInput(fixture, policy));
      expect(quote.carryPercent).toBe(100);
      expect(quote.carriedPhp).toBe(10000);
      expect(quote.feePhp).toBe(0);
    }
  });

  it('agrees on every Date change display string', () => {
    const shapes = [
      clientPolicy.buildCancellationPreset('moderate', { remedy: 'reschedule' }),
      clientPolicy.buildCancellationPreset('firm', { remedy: 'reschedule' }),
      clientPolicy.buildCancellationPreset('custom', {
        tiers: [
          { daysBefore: 20, refundPercent: 100 },
          { daysBefore: 5, refundPercent: 40 },
        ],
        remedy: 'reschedule',
      }),
    ];
    for (const shape of shapes) {
      expect(clientPolicy.resolveCancellationPolicyDisplay(shape)).toEqual(
        serverPolicy.resolveCancellationPolicyDisplay(shape)
      );
    }
  });
});
