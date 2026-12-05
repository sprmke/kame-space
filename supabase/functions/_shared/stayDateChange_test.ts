/**
 * Stay date change — money preservation and night math.
 * Run: deno test --allow-env --allow-net supabase/functions/_shared/stayDateChange_test.ts
 */

import { assert, assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  dateChangeStatusClearPatch,
  pendingDocumentsClearPatchForGuestEditRevert,
} from './statusMachine.ts';
import { canChangeStayDates, occupiedNightKeys } from './stayDateChange.ts';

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

Deno.test('the generic revert still clears money (unchanged behaviour)', () => {
  const patch = pendingDocumentsClearPatchForGuestEditRevert();
  assertEquals(patch.guest_balance_paid_amount, null);
  assertEquals(patch.parking_rate_paid, null);
});

Deno.test('the two patches differ only in money and parking receipt keys', () => {
  const generic = pendingDocumentsClearPatchForGuestEditRevert();
  const dateChange = dateChangeStatusClearPatch();
  const moneyKeys = new Set([
    'guest_balance_paid_amount',
    'guest_balance_payment_receipt_url',
    'parking_rate_paid',
    'parking_payment_receipt_url',
  ]);
  for (const key of Object.keys(generic)) {
    if (moneyKeys.has(key)) {
      assert(!(key in dateChange), `${key} must not be cleared on a date change`);
    } else {
      assertEquals(dateChange[key], generic[key], `${key} should reset the same way`);
    }
  }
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
