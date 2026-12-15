/**
 * Shared stay date change helper.
 *
 * One write path for the host Reschedule action and for approving a guest date
 * change request. Both move the stay, clear workflow progress, and keep every
 * money record. Anything else that needs to move a stay should call this rather
 * than patch `guest_submissions` directly.
 *
 * Plan: docs/workflow/for-testing/reschedulable-cancellation-policy.md §7.4
 */

import dayjs from 'dayjs';
import { buildActorContext, logActivity, type ActorContext } from './activityLog.ts';
import { createServiceClient } from './orgAuth.ts';
import { assertStayWithinContract } from './propertyLifecycle.ts';
import { loadBookedDateKeys } from './propertyPricing.ts';
import { resolveOrganizationIdForProperty } from './propertyScope.ts';
import {
  dateChangeStatusClearPatch,
  pendingDocumentsClearCompletionsJsonbPatch,
} from './statusMachine.ts';
import { normalizeDateToYYYYMMDD, occupiedStayNights } from './utils.ts';

/** Statuses a stay can still be moved in. */
export const STAY_DATE_CHANGE_STATUSES: ReadonlySet<string> = new Set([
  'PENDING_REVIEW',
  'PENDING_DOCUMENTS',
  'PENDING_GAF',
  'PENDING_PARKING_REQUEST',
  'PENDING_PET_REQUEST',
  'READY_FOR_CHECKIN',
]);

export function canChangeStayDates(status: string | null | undefined): boolean {
  return STAY_DATE_CHANGE_STATUSES.has(String(status ?? '').trim());
}

/** Booking money inputs that shaped the approval quote. */
const APPROVAL_PAYMENT_GUARD_COLUMNS = [
  'down_payment',
  'guest_balance_paid_amount',
  'security_deposit',
  'has_pets',
  'pet_fee',
  'guest_additional_fee',
  'need_parking',
  'parking_fee_included_in_downpayment',
  'parking_rate_guest',
] as const;

/**
 * Compare-and-swap values for a guest-request approval. A payment saved after
 * the booking was read makes the approval write match no row, so the stale
 * allocation cannot be committed.
 */
export function approvalPaymentGuard(
  booking: Record<string, unknown>
): Array<{ column: string; value: unknown }> {
  return APPROVAL_PAYMENT_GUARD_COLUMNS.map((column) => ({
    column,
    value: booking[column] ?? null,
  }));
}

export class StayDateChangeError extends Error {
  status: number;
  code: string;
  constructor(message: string, code = 'stay_date_change_failed', status = 409) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toGuestDate(value: string): string {
  const normalized = normalizeDateToYYYYMMDD(value);
  const parsed = normalized ? dayjs(normalized, 'YYYY-MM-DD', true) : null;
  if (!parsed || !parsed.isValid()) {
    throw new StayDateChangeError(`Invalid date: ${value}`, 'invalid_dates', 400);
  }
  return parsed.format('MM-DD-YYYY');
}

/** Night keys a stay occupies. Same-day stays occupy one night. */
export function occupiedNightKeys(checkInDate: string, checkOutDate: string): string[] {
  const checkIn = normalizeDateToYYYYMMDD(checkInDate);
  const checkOut = normalizeDateToYYYYMMDD(checkOutDate);
  if (!checkIn || !checkOut || checkOut < checkIn) return [];
  const out = checkIn === checkOut ? dayjs(checkIn).add(1, 'day') : dayjs(checkOut);
  const keys: string[] = [];
  for (let cursor = dayjs(checkIn); cursor.isBefore(out); cursor = cursor.add(1, 'day')) {
    keys.push(cursor.format('YYYY-MM-DD'));
  }
  return keys;
}

export type ApplyStayDateChangeInput = {
  booking: Record<string, unknown>;
  checkInDate: string;
  checkOutDate: string;
  /** Omit when the caller logs its own `booking.rescheduled` event. */
  actor?: ActorContext | null;
  /** Guest-request approval: the host-confirmed total and fee. */
  approval?: {
    approvedTotalPhp: number | null;
    approvedFeePhp: number;
    requestId?: string | null;
    /** Adjust retained payment credit when the old payment exceeds the new total. */
    paymentCreditPatch?: { down_payment?: number; guest_balance_paid_amount?: number };
  } | null;
  /** Reject when the row moved since it was read. */
  expectedStatus?: string | null;
};

export type ApplyStayDateChangeResult = {
  booking: Record<string, unknown>;
  changedColumns: string[];
};

export function recomputedVoucherDiscount(
  booking: Record<string, unknown>,
  newTotalPhp: number | null
): number | null {
  if (newTotalPhp == null) return null;
  const percent = Number(booking.applied_voucher_percent);
  if (Number.isFinite(percent) && percent > 0) {
    return Math.round((newTotalPhp * percent) / 100);
  }
  const fixed = Number(booking.applied_voucher_discount_php);
  if (Number.isFinite(fixed) && fixed > 0) {
    return Math.min(fixed, Math.round(newTotalPhp));
  }
  return null;
}

/**
 * The generated GAF and pet request PDFs carry the old dates. Clear both so a later
 * "send request" regenerates for the new stay instead of resending stale paper.
 */
export function dateChangeRequestPdfClearPatch(): Record<string, null> {
  return { gaf_request_pdf_url: null, pet_request_pdf_url: null };
}

/** `booking_rate` is stored net of the voucher discount everywhere else. */
export function netApprovedStayTotal(
  approvedTotalPhp: number,
  voucherDiscountPhp: number | null
): number {
  return Math.max(0, Math.round(approvedTotalPhp) - (voucherDiscountPhp ?? 0));
}

/**
 * Move a booking to new dates and return it to `PENDING_REVIEW`.
 *
 * - Rejects statuses past check-in, bad date order, contract end, and overlaps.
 * - Clears document/substep progress but keeps paid money (M3).
 * - On a guest approval also stamps the approved total, fee and change count.
 */
export async function applyStayDateChange(
  input: ApplyStayDateChangeInput
): Promise<ApplyStayDateChangeResult> {
  const booking = input.booking;
  const bookingId = String(booking.id ?? '').trim();
  const propertyId = String(booking.property_id ?? '').trim();
  if (!bookingId || !propertyId) {
    throw new StayDateChangeError('Booking not found', 'not_found', 404);
  }

  const currentStatus = String(booking.status ?? '').trim();
  const expectedStatus = (input.expectedStatus ?? currentStatus).trim();
  if (!canChangeStayDates(expectedStatus)) {
    throw new StayDateChangeError(
      'This booking can no longer be rescheduled.',
      'not_reschedulable'
    );
  }

  const checkIn = normalizeDateToYYYYMMDD(input.checkInDate);
  const checkOut = normalizeDateToYYYYMMDD(input.checkOutDate);
  if (!checkIn || !checkOut) {
    throw new StayDateChangeError('Choose valid new dates', 'invalid_dates', 400);
  }
  if (checkOut < checkIn) {
    throw new StayDateChangeError(
      'Check-out date cannot be before check-in date',
      'invalid_dates',
      400
    );
  }

  await assertStayWithinContract(propertyId, checkOut);

  const booked = new Set(
    await loadBookedDateKeys(propertyId, checkIn, checkOut, { excludeBookingId: bookingId })
  );
  const wanted = occupiedNightKeys(checkIn, checkOut);
  if (wanted.some((night) => booked.has(night))) {
    throw new StayDateChangeError(
      'Those dates overlap another booking on this property.',
      'BOOKING_DATE_CONFLICT'
    );
  }

  const patch: Record<string, unknown> = {
    check_in_date: toGuestDate(checkIn),
    check_out_date: toGuestDate(checkOut),
    // Same-day stays occupy one night (day use).
    number_of_nights: occupiedStayNights(checkIn, checkOut),
    ...dateChangeStatusClearPatch(),
    ...dateChangeRequestPdfClearPatch(),
    document_requirement_completions: pendingDocumentsClearCompletionsJsonbPatch(
      booking.document_requirement_completions
    ),
    status: 'PENDING_REVIEW',
    status_updated_at: new Date().toISOString(),
    date_change_requested_at: null,
  };

  if (input.approval) {
    const approvedTotal =
      input.approval.approvedTotalPhp == null ? null : Math.round(input.approval.approvedTotalPhp);
    if (approvedTotal != null) {
      // `booking_rate` is the net stay rate everywhere else (the voucher discount is
      // subtracted before it is stored). Store the net here too, or the guest is
      // billed the gross amount and the voucher is lost.
      const voucherDiscount = recomputedVoucherDiscount(booking, approvedTotal);
      patch.booking_rate = netApprovedStayTotal(approvedTotal, voucherDiscount);
      if (voucherDiscount != null) {
        patch.applied_voucher_discount_php = voucherDiscount;
      }
    }
    patch.date_change_fee_php = Math.max(0, Math.round(input.approval.approvedFeePhp));
    const creditPatch = input.approval.paymentCreditPatch;
    if (creditPatch) {
      if (typeof creditPatch.down_payment === 'number') {
        patch.down_payment = Math.max(0, creditPatch.down_payment);
      }
      if (typeof creditPatch.guest_balance_paid_amount === 'number') {
        patch.guest_balance_paid_amount = Math.max(0, creditPatch.guest_balance_paid_amount);
      }
    }
    patch.guest_date_change_count =
      Math.max(0, Number(booking.guest_date_change_count) || 0) + 1;
  }

  const supabase = createServiceClient();
  let updateQuery = supabase
    .from('guest_submissions')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', bookingId)
    .eq('property_id', propertyId)
    .eq('status', expectedStatus);
  if (input.approval) {
    for (const guard of approvalPaymentGuard(booking)) {
      updateQuery =
        guard.value === null
          ? updateQuery.is(guard.column, null)
          : updateQuery.eq(guard.column, guard.value);
    }
  }
  const { data, error } = await updateQuery.select('*').maybeSingle();

  if (error) {
    // 23P01 = exclusion_violation from the DB stay-overlap guard.
    if (error.code === '23P01') {
      throw new StayDateChangeError(
        'Those dates overlap another booking on this property.',
        'BOOKING_DATE_CONFLICT'
      );
    }
    throw new StayDateChangeError(error.message, 'stay_date_change_failed', 500);
  }
  if (!data) {
    throw new StayDateChangeError(
      'The booking changed while you were working. Refresh and try again.',
      'STATUS_CONFLICT'
    );
  }

  // A host move closes any open guest request: the guest sees the host's new
  // dates, not a stale request they can no longer act on (R19).
  if (!input.approval) {
    await supabase
      .from('booking_change_requests')
      .update({
        status: 'superseded',
        resolved_at: new Date().toISOString(),
        resolved_by: input.actor?.userId ?? null,
      })
      .eq('booking_id', bookingId)
      .eq('status', 'open');
  }

  const organizationId = input.actor
    ? await resolveOrganizationIdForProperty(propertyId).catch(() => null)
    : null;
  if (organizationId && input.actor) {
    await logActivity({
      action: 'booking.rescheduled',
      organizationId,
      propertyId,
      actor: input.actor,
      targetType: 'booking',
      targetId: bookingId,
      targetLabel: String(data.primary_guest_name ?? '') || null,
      metadata: {
        by: input.approval ? 'guest_request' : 'host',
        from_check_in: String(booking.check_in_date ?? ''),
        from_check_out: String(booking.check_out_date ?? ''),
        to_check_in: checkIn,
        to_check_out: checkOut,
        fee_php: patch.date_change_fee_php ?? 0,
        request_id: input.approval?.requestId ?? null,
      },
    });
  }

  return { booking: data as Record<string, unknown>, changedColumns: Object.keys(patch) };
}

export { buildActorContext };
