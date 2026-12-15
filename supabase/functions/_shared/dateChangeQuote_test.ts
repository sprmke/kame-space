/**
 * Date change quote — the worked money table from the plan, plus the guards.
 * Run: deno test --allow-env --allow-net supabase/functions/_shared/dateChangeQuote_test.ts
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { buildCancellationPreset } from './cancellationPolicy.ts';
import {
  computeDateChangeQuote,
  dateChangeQuoteFingerprint,
  reconcileDateChangeApproval,
  type DateChangeQuoteInput,
} from './dateChangeQuote.ts';

const CHECK_IN = '2027-02-04';
const CHECK_OUT = '2027-02-08';

function base(overrides: Partial<DateChangeQuoteInput> = {}): DateChangeQuoteInput {
  return {
    policy: buildCancellationPreset('moderate', { remedy: 'reschedule' }),
    booking: {
      bookingRate: 10000,
      downPayment: 2000,
      guestBalancePaid: 0,
      securityDeposit: 0,
      checkInDate: CHECK_IN,
      checkOutDate: CHECK_OUT,
      status: 'PENDING_REVIEW',
      externalSource: null,
      guestDateChangeCount: 0,
    },
    checkInTime: '14:00',
    evaluatedAt: '2027-01-25T06:00:00.000Z', // 10 days before check-in
    newCheckInDate: '2027-03-10',
    newCheckOutDate: '2027-03-14',
    newStayTotalPhp: 8000,
    ...overrides,
  };
}

Deno.test('moderate, 10 days before, cheaper dates', () => {
  const quote = computeDateChangeQuote(base());
  assertEquals(quote.allowed, true);
  assertEquals(quote.carryPercent, 100);
  assertEquals(quote.carriedPhp, 2000);
  assertEquals(quote.feePhp, 0);
  assertEquals(quote.newBalancePhp, 6000);
  assertEquals(quote.notRefundedPhp, 0);
  assertEquals(quote.windowEndYmd, '2027-08-03');
});

Deno.test('moderate, 10 days before, pricier dates', () => {
  const quote = computeDateChangeQuote(base({ newStayTotalPhp: 12000 }));
  assertEquals(quote.allowed, true);
  assertEquals(quote.carriedPhp, 2000);
  assertEquals(quote.newBalancePhp, 10000);
});

Deno.test('firm, 10 days before, the 50% tier is a change fee', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('firm', { remedy: 'reschedule' }),
      newStayTotalPhp: 12000,
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.carryPercent, 50);
  assertEquals(quote.carriedPhp, 1000);
  assertEquals(quote.feePhp, 1000);
  assertEquals(quote.newBalancePhp, 11000);
});

Deno.test('firm, 20 days before, full carry-over', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('firm', { remedy: 'reschedule' }),
      evaluatedAt: '2027-01-15T06:00:00.000Z',
      newStayTotalPhp: 12000,
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.carryPercent, 100);
  assertEquals(quote.carriedPhp, 2000);
  assertEquals(quote.feePhp, 0);
  assertEquals(quote.newBalancePhp, 10000);
});

Deno.test('moderate, 2 days before, is not allowed', () => {
  const quote = computeDateChangeQuote(base({ evaluatedAt: '2027-02-02T06:00:00.000Z' }));
  assertEquals(quote.allowed, false);
  assertEquals(quote.blockReason, 'after_last_deadline');
});

Deno.test('nothing paid yet means a normal booking flow balance', () => {
  const quote = computeDateChangeQuote(
    base({
      booking: { ...base().booking, downPayment: 0 },
      newStayTotalPhp: 12000,
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.carriedPhp, 0);
  assertEquals(quote.feePhp, 0);
  assertEquals(quote.newBalancePhp, 12000);
});

Deno.test('fully prepaid and cheaper dates never refunds the difference', () => {
  const quote = computeDateChangeQuote(
    base({
      booking: { ...base().booking, downPayment: 10000 },
      newStayTotalPhp: 8000,
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.carriedPhp, 10000);
  assertEquals(quote.newBalancePhp, 0);
  assertEquals(quote.notRefundedPhp, 2000);
  assert(quote.warnings.some((line) => line.includes('not refunded')));
});

Deno.test('the security deposit is not part of what carries over', () => {
  const quote = computeDateChangeQuote(
    base({
      booking: { ...base().booking, downPayment: 8000, guestBalancePaid: 5000, securityDeposit: 2000 },
      evaluatedAt: '2027-01-15T06:00:00.000Z',
    })
  );
  // Paid 13,000; the SD is 2,000, so 11,000 is stay money.
  assertEquals(quote.paidForStayPhp, 11000);
  assertEquals(quote.securityDepositPhp, 2000);
  assertEquals(quote.carriedPhp, 11000);
});

Deno.test('guards: policy, status, channel, past, same dates, window, change used', () => {
  assertEquals(
    computeDateChangeQuote(base({ policy: buildCancellationPreset('moderate') })).blockReason,
    'policy_not_date_change'
  );
  assertEquals(computeDateChangeQuote(base({ policy: null })).blockReason, 'unset_policy');
  assertEquals(
    computeDateChangeQuote(
      base({ booking: { ...base().booking, status: 'COMPLETED' } })
    ).blockReason,
    'status'
  );
  assertEquals(
    computeDateChangeQuote(
      base({ booking: { ...base().booking, externalSource: 'Airbnb' } })
    ).blockReason,
    'external'
  );
  assertEquals(
    computeDateChangeQuote(
      base({ booking: { ...base().booking, guestDateChangeCount: 1 } })
    ).blockReason,
    'change_used'
  );
  assertEquals(
    computeDateChangeQuote(base({ newCheckInDate: '2027-01-01', newCheckOutDate: '2027-01-03' }))
      .blockReason,
    'in_past'
  );
  assertEquals(
    computeDateChangeQuote(base({ newCheckInDate: CHECK_IN, newCheckOutDate: CHECK_OUT }))
      .blockReason,
    'same_dates'
  );
  // The stored booking uses MM-DD-YYYY while the request uses YYYY-MM-DD.
  assertEquals(
    computeDateChangeQuote(
      base({
        booking: {
          ...base().booking,
          checkInDate: '02-04-2027',
          checkOutDate: '02-08-2027',
        },
        newCheckInDate: '2027-02-04',
        newCheckOutDate: '2027-02-08',
      })
    ).blockReason,
    'same_dates'
  );
  assertEquals(
    computeDateChangeQuote(base({ newCheckInDate: '2027-09-01', newCheckOutDate: '2027-09-03' }))
      .blockReason,
    'outside_window'
  );
  assertEquals(
    computeDateChangeQuote(base({ newCheckInDate: '2027-03-14', newCheckOutDate: '2027-03-10' }))
      .blockReason,
    'invalid_dates'
  );
});

Deno.test('a 90 day window blocks dates past it', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', {
        remedy: 'reschedule',
        rescheduleWindowDays: 90,
      }),
      newCheckInDate: '2027-05-10',
      newCheckOutDate: '2027-05-12',
    })
  );
  assertEquals(quote.windowEndYmd, '2027-05-05');
  assertEquals(quote.blockReason, 'outside_window');
});

Deno.test('impossible calendar dates are rejected, not rolled forward', () => {
  const quote = computeDateChangeQuote(
    base({ newCheckInDate: '2027-02-31', newCheckOutDate: '2027-03-02' })
  );
  assertEquals(quote.allowed, false);
  assertEquals(quote.blockReason, 'invalid_dates');
});

Deno.test('same-day stay counts as one night', () => {
  const quote = computeDateChangeQuote(
    base({ newCheckInDate: '2027-03-10', newCheckOutDate: '2027-03-10' })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.nightsAfter, 1);
});

Deno.test('pet and additional fees already paid are not carried to the new dates', () => {
  // DP 2000 + balance 1100 paid; the balance holds pet 300 and additional 200.
  const quote = computeDateChangeQuote(
    base({
      booking: {
        ...base().booking,
        guestBalancePaid: 1100,
        petFee: 300,
        hasPets: true,
        additionalFee: 200,
      },
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.feesNotCarriedPhp, 500);
  assertEquals(quote.paidForStayPhp, 2600);
  assertEquals(quote.carriedPhp, 2600);
  // 8000 - 2600 carried, plus the 500 of pet and additional fees charged again.
  assertEquals(quote.newBalancePhp, 5900);
});

Deno.test('a pet fee is ignored when the guest is not bringing pets', () => {
  const quote = computeDateChangeQuote(
    base({
      booking: { ...base().booking, guestBalancePaid: 300, petFee: 300, hasPets: false },
    })
  );
  assertEquals(quote.feesNotCarriedPhp, 0);
  assertEquals(quote.carriedPhp, 2300);
});

Deno.test('the security deposit cannot be read as a paid pet fee', () => {
  // Balance paid 1000 is exactly the deposit, so no fee has been paid.
  const quote = computeDateChangeQuote(
    base({
      booking: {
        ...base().booking,
        securityDeposit: 1000,
        guestBalancePaid: 1000,
        petFee: 300,
        hasPets: true,
      },
    })
  );
  assertEquals(quote.feesNotCarriedPhp, 0);
  assertEquals(quote.carriedPhp, 2000);
});

Deno.test('parking paid inside the down payment is not carried', () => {
  const quote = computeDateChangeQuote(
    base({ booking: { ...base().booking, parkingFeeInDownPayment: 500 } })
  );
  assertEquals(quote.parkingNotCarriedPhp, 500);
  assertEquals(quote.carriedPhp, 1500);
  assertEquals(quote.feesNotCarriedPhp, 0);
});

Deno.test('a flat reschedule fee is added to the fee and the balance', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', { remedy: 'reschedule', rescheduleFeePhp: 500 }),
    })
  );
  assertEquals(quote.flatFeePhp, 500);
  assertEquals(quote.feePhp, 500);
  assertEquals(quote.carriedPhp, 2000);
  assertEquals(quote.newBalancePhp, 6500);
});

Deno.test('no limit window allows any new check-in, 1 month window blocks a later one', () => {
  const anyDate = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', { remedy: 'reschedule', rescheduleWindowDays: 0 }),
      newCheckInDate: '2029-03-10',
      newCheckOutDate: '2029-03-14',
    })
  );
  assertEquals(anyDate.allowed, true);
  assertEquals(anyDate.windowEndYmd, null);
  const oneMonth = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', { remedy: 'reschedule', rescheduleWindowDays: 30 }),
    })
  );
  assertEquals(oneMonth.blockReason, 'outside_window');
});


Deno.test('the fingerprint changes when material terms change', () => {
  const first = computeDateChangeQuote(base());
  const second = computeDateChangeQuote(base({ newStayTotalPhp: 9000 }));
  const same = computeDateChangeQuote(base());
  assertEquals(
    dateChangeQuoteFingerprint(first, '2027-03-10', '2027-03-14'),
    dateChangeQuoteFingerprint(same, '2027-03-10', '2027-03-14')
  );
  assert(
    dateChangeQuoteFingerprint(first, '2027-03-10', '2027-03-14') !==
      dateChangeQuoteFingerprint(second, '2027-03-10', '2027-03-14')
  );
});

Deno.test('approval reconciliation keeps a flat fee payable when old credit exceeds the new total', () => {
  // Paid 10,000, new stay 5,000, flat fee 500: the excess 5,000 is forfeited,
  // so the retained credit drops to 5,000 and the guest still owes the fee.
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', {
        remedy: 'reschedule',
        rescheduleFeePhp: 500,
      }),
      booking: { ...base().booking, downPayment: 10000 },
      newStayTotalPhp: 5000,
    })
  );
  assertEquals(quote.carriedPhp, 10000);
  assertEquals(quote.newBalancePhp, 500);
  const reconciled = reconcileDateChangeApproval({
    quote,
    approvedTotalPhp: 5000,
    downPayment: 10000,
    guestBalancePaid: 0,
  });
  assertEquals(reconciled.approvedFeePhp, 500);
  assertEquals(reconciled.newBalancePhp, 500);
  // Received payments stay as recorded cash; credit and excess are stored separately.
  assertEquals(reconciled.downPaymentPhp, 10000);
  assertEquals(reconciled.guestBalancePaidPhp, 0);
  assertEquals(reconciled.appliedCreditPhp, 5000);
  assertEquals(reconciled.retainedExcessPhp, 5000);
  // Booking balance after the write: 5000 - 10000 + 500 fee + 5000 retained = 500.
  assertEquals(5000 - 10000 + reconciled.approvedFeePhp + 5000, 500);
});

Deno.test('voucher discount caps retained credit against the adjusted new total', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', {
        remedy: 'reschedule',
        rescheduleFeePhp: 500,
      }),
      booking: { ...base().booking, downPayment: 10000, voucherDiscountPhp: 1000 },
      newStayTotalPhp: 8000,
    })
  );
  assertEquals(quote.newTotalPhp, 8000);
  assertEquals(quote.voucherDiscountPhp, 1000);
  assertEquals(quote.voucherAdjustedTotalPhp, 7000);
  assertEquals(quote.newBalancePhp, 500);
  assertEquals(quote.notRefundedPhp, 3000);
  const reconciled = reconcileDateChangeApproval({
    quote,
    approvedTotalPhp: 8000,
    downPayment: 10000,
    guestBalancePaid: 0,
  });
  assertEquals(reconciled.voucherDiscountPhp, 1000);
  assertEquals(reconciled.approvedFeePhp, 500);
  assertEquals(reconciled.appliedCreditPhp, 7000);
  assertEquals(reconciled.retainedExcessPhp, 3000);
  assertEquals(reconciled.newBalancePhp, 500);
  // Persisted booking_rate is net (7000), received down stays 10000, fee 500.
  assertEquals(7000 - 10000 + reconciled.approvedFeePhp + reconciled.retainedExcessPhp, 500);
});

Deno.test('percent voucher discount is recomputed on the new stay total', () => {
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('moderate', {
        remedy: 'reschedule',
        rescheduleFeePhp: 500,
      }),
      booking: { ...base().booking, downPayment: 10000, voucherPercent: 10 },
      newStayTotalPhp: 8000,
    })
  );
  assertEquals(quote.voucherDiscountPhp, 800);
  assertEquals(quote.voucherAdjustedTotalPhp, 7200);
  assertEquals(quote.newBalancePhp, 500);
  const reconciled = reconcileDateChangeApproval({
    quote,
    approvedTotalPhp: 8000,
    downPayment: 10000,
    guestBalancePaid: 0,
  });
  assertEquals(reconciled.appliedCreditPhp, 7200);
  assertEquals(reconciled.retainedExcessPhp, 2800);
});

Deno.test('approval keeps the tier acknowledged in the quote', () => {
  // At 10 days before check-in the firm policy's 50% tier applies, but the guest
  // acknowledged a full-carry quote before the cutoff.
  const quote = computeDateChangeQuote(
    base({
      policy: buildCancellationPreset('firm', { remedy: 'reschedule' }),
      evaluatedAt: '2027-01-25T06:00:00.000Z',
      carryPercentOverride: 100,
      newStayTotalPhp: 8000,
    })
  );
  assertEquals(quote.allowed, true);
  assertEquals(quote.carryPercent, 100);
  assertEquals(quote.carriedPhp, 2000);
  assertEquals(quote.feePhp, 0);
  assertEquals(quote.newBalancePhp, 6000);
});

Deno.test('a payment recorded after the request is included when approval recomputes the quote', () => {
  const policy = buildCancellationPreset('moderate', { remedy: 'reschedule' });
  const beforePayment = computeDateChangeQuote(
    base({
      policy,
      booking: {
        ...base().booking,
        petFee: 300,
        hasPets: true,
        additionalFee: 200,
        guestBalancePaid: 0,
      },
    })
  );
  assertEquals(beforePayment.feesNotCarriedPhp, 0);
  assertEquals(beforePayment.newBalancePhp, 6000);

  const afterPayment = computeDateChangeQuote(
    base({
      policy,
      booking: {
        ...base().booking,
        petFee: 300,
        hasPets: true,
        additionalFee: 200,
        guestBalancePaid: 500,
      },
    })
  );
  assertEquals(afterPayment.feesNotCarriedPhp, 500);
  assertEquals(afterPayment.carriedPhp, 2000);
  const reconciled = reconcileDateChangeApproval({
    quote: afterPayment,
    approvedTotalPhp: 8000,
    downPayment: 2000,
    guestBalancePaid: 500,
  });
  assertEquals(reconciled.approvedFeePhp, 500);
  // Stored fee 500 + charged-again fee 500 added to total: 6000 - 500 paid = 6500.
  assertEquals(reconciled.newBalancePhp, 6500);
  assertEquals(8000 - 2000 + 500 + 500 - 500, 6500);
});
