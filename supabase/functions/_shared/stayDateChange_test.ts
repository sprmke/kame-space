/**
 * Stay date change — money preservation and night math.
 * Run: deno test --allow-env --allow-net supabase/functions/_shared/stayDateChange_test.ts
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  dateChangeStatusClearPatch,
  pendingDocumentsClearPatchForGuestEditRevert,
} from './statusMachine.ts';
import {
  approvalCreditColumns,
  approvalPaymentGuard,
  canChangeStayDates,
  dateChangeRequestPdfClearPatch,
  netApprovedStayTotal,
  occupiedNightKeys,
  recomputedVoucherDiscount,
} from './stayDateChange.ts';

Deno.test('a date change keeps every money record the guest paid', () => {
  const patch = dateChangeStatusClearPatch();
  // F1: the generic guest-edit revert drops these and makes the refund calculator
  // under-report what the guest paid.
  assert(!('guest_balance_paid_amount' in patch));
  assert(!('guest_balance_payment_receipt_url' in patch));
  assert(!('parking_rate_paid' in patch));
  assert(!('parking_payment_receipt_url' in patch));
  // Workflow progress still resets for the new dates.
  assertEquals(patch.gaf_completed_at, null);
  assertEquals(patch.approved_gaf_pdf_url, null);
  assertEquals(patch.parking_owner, null);
});

Deno.test('the generic revert keeps received balance payments but still clears parking money', () => {
  const patch = pendingDocumentsClearPatchForGuestEditRevert();
  assert(!('guest_balance_paid_amount' in patch));
  assert(!('guest_balance_payment_receipt_url' in patch));
  assertEquals(patch.parking_rate_paid, null);
});

Deno.test('the two patches differ only in parking money keys', () => {
  const generic = pendingDocumentsClearPatchForGuestEditRevert();
  const dateChange = dateChangeStatusClearPatch();
  const parkingKeys = new Set(['parking_rate_paid', 'parking_payment_receipt_url']);
  assertEquals(Object.keys(generic).filter((key) => parkingKeys.has(key)).sort(), [
    'parking_payment_receipt_url',
    'parking_rate_paid',
  ]);
  assertEquals(
    Object.keys(dateChange).filter((key) => parkingKeys.has(key)),
    []
  );
  for (const key of Object.keys(generic)) {
    if (parkingKeys.has(key)) continue;
    assertEquals(dateChange[key], generic[key], `${key} should reset the same way`);
  }
});

Deno.test('the approved total is stored net of the voucher discount', () => {
  // A percent voucher: booking_rate must be the net stay rate, as everywhere else.
  const percentBooking = { applied_voucher_percent: 10 };
  const discount = recomputedVoucherDiscount(percentBooking, 12000);
  assertEquals(discount, 1200);
  assertEquals(netApprovedStayTotal(12000, discount), 10800);

  // A legacy fixed voucher cannot exceed the new total.
  const fixed = recomputedVoucherDiscount({ applied_voucher_discount_php: 5000 }, 3000);
  assertEquals(fixed, 3000);
  assertEquals(netApprovedStayTotal(3000, fixed), 0);

  // No voucher leaves the total untouched.
  assertEquals(recomputedVoucherDiscount({}, 12000), null);
  assertEquals(netApprovedStayTotal(12000, null), 12000);
});

Deno.test('a date change clears the generated request PDFs', () => {
  // The stored GAF / pet request PDFs carry the old dates (plan section 7.4).
  assertEquals(dateChangeStatusClearPatch().approved_gaf_pdf_url, null);
  assertEquals(dateChangeRequestPdfClearPatch(), {
    gaf_request_pdf_url: null,
    pet_request_pdf_url: null,
  });
});

Deno.test('canChangeStayDates guards checkout onward', () => {
  assertEquals(canChangeStayDates('READY_FOR_CHECKIN'), true);
  assertEquals(canChangeStayDates('PENDING_REVIEW'), true);
  assertEquals(canChangeStayDates('READY_FOR_CHECKOUT'), false);
  assertEquals(canChangeStayDates('COMPLETED'), false);
  assertEquals(canChangeStayDates('CANCELLED'), false);
});

Deno.test('occupied nights are [check-in, check-out) and same-day is one night', () => {
  assertEquals(occupiedNightKeys('2027-02-04', '2027-02-07'), [
    '2027-02-04',
    '2027-02-05',
    '2027-02-06',
  ]);
  assertEquals(occupiedNightKeys('2027-02-04', '2027-02-04'), ['2027-02-04']);
  assertEquals(occupiedNightKeys('2027-02-07', '2027-02-04'), []);
});


Deno.test('approval stores credit caps without rewriting received payment fields', () => {
  const columns = approvalCreditColumns({ appliedCreditPhp: 7000, retainedExcessPhp: 3000.4 });
  assertEquals(columns, {
    date_change_applied_credit_php: 7000,
    date_change_retained_excess_php: 3000,
  });
  assert(!('down_payment' in columns));
  assert(!('guest_balance_paid_amount' in columns));
});

Deno.test('guest approval swaps on the payment fields that shaped its quote', () => {
  const guard = approvalPaymentGuard({
    down_payment: 2000,
    guest_balance_paid_amount: 500,
    security_deposit: null,
    has_pets: true,
    pet_fee: 300,
    guest_additional_fee: 200,
    need_parking: false,
    parking_fee_included_in_downpayment: null,
    parking_rate_guest: null,
  });
  const byColumn = Object.fromEntries(guard.map((entry) => [entry.column, entry.value]));
  assertEquals(byColumn.guest_balance_paid_amount, 500);
  assertEquals(byColumn.down_payment, 2000);
  assertEquals(byColumn.security_deposit, null);
  assertEquals(byColumn.has_pets, true);
  assertEquals(byColumn.pet_fee, 300);
  assertEquals(byColumn.need_parking, false);
  assertEquals(
    guard.map((entry) => entry.column),
    [
      'down_payment',
      'guest_balance_paid_amount',
      'security_deposit',
      'has_pets',
      'pet_fee',
      'guest_additional_fee',
      'need_parking',
      'parking_fee_included_in_downpayment',
      'parking_rate_guest',
    ]
  );
});
