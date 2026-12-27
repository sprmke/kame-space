/**
 * Date change request service — quote, create, withdraw, decline, approve,
 * supersede and expire.
 *
 * The guest never prices a request; the server recomputes the quote from the
 * property calendar and ignores any amount the client sends. The host can
 * approve at or below the quoted total, never above it.
 *
 * Plan: docs/workflow/for-testing/reschedulable-cancellation-policy.md §7.3-7.5
 */

import {
  readCancellationPolicySnapshot,
  resolveCancellationPolicyDisplay,
  type CancellationPolicy,
} from './cancellationPolicy.ts';
import {
  computeDateChangeQuote,
  dateChangeBookingInputFromRow,
  dateChangeQuoteFingerprint,
  reconcileDateChangeApproval,
  type DateChangeQuote,
} from './dateChangeQuote.ts';
import { createServiceClient } from './orgAuth.ts';
import {
  computeDefaultBookingRateFromDefaults,
  loadBookedDateKeys,
  loadPropertyPricing,
} from './propertyPricing.ts';
import { assertStayWithinContract, PropertyLifecycleError } from './propertyLifecycle.ts';
import { resolveOrganizationIdForProperty } from './propertyScope.ts';
import { createNotification } from './notificationService.ts';
import { buildActorContext, logActivity, type ActorContext } from './activityLog.ts';
import { sendDateChangeRequestGuest, sendDateChangeRequestHost } from './emailService.ts';
import {
  applyStayDateChange,
  occupiedNightKeys,
  StayDateChangeError,
} from './stayDateChange.ts';
import { manilaCheckInInstant } from './cancellationRefund.ts';
import { occupiedStayNights } from './utils.ts';

export const DATE_CHANGE_REQUEST_COLUMNS =
  'id, booking_id, property_id, kind, status, from_check_in, from_check_out, to_check_in, to_check_out, quote, approved_total_php, approved_fee_php, guest_note, host_message, requested_at, resolved_at, resolved_by, created_at, updated_at' as const;

export class DateChangeRequestError extends Error {
  status: number;
  code: string;
  constructor(message: string, code = 'date_change_request_failed', status = 409) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export type DateChangeRequestRow = {
  id: string;
  booking_id: string;
  property_id: string;
  status: 'open' | 'approved' | 'declined' | 'withdrawn' | 'expired' | 'superseded';
  from_check_in: string;
  from_check_out: string;
  to_check_in: string;
  to_check_out: string;
  quote: Record<string, unknown>;
  approved_total_php: number | null;
  approved_fee_php: number | null;
  guest_note: string | null;
  host_message: string | null;
  requested_at: string;
  resolved_at: string | null;
};

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

type BookingRow = Record<string, unknown>;

async function loadBooking(bookingId: string): Promise<BookingRow> {
  const { data, error } = await createServiceClient()
    .from('guest_submissions')
    .select('*')
    .eq('id', bookingId)
    .maybeSingle();
  if (error || !data) throw new DateChangeRequestError('Booking not found', 'not_found', 404);
  return data as BookingRow;
}

export async function loadOpenDateChangeRequest(
  bookingId: string
): Promise<DateChangeRequestRow | null> {
  const { data, error } = await createServiceClient()
    .from('booking_change_requests')
    .select(DATE_CHANGE_REQUEST_COLUMNS)
    .eq('booking_id', bookingId)
    .eq('status', 'open')
    .maybeSingle();
  if (error) return null;
  return (data as DateChangeRequestRow | null) ?? null;
}

async function loadLastDateChangeRequest(
  bookingId: string
): Promise<DateChangeRequestRow | null> {
  const { data, error } = await createServiceClient()
    .from('booking_change_requests')
    .select(DATE_CHANGE_REQUEST_COLUMNS)
    .eq('booking_id', bookingId)
    .order('requested_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) return null;
  return (data as DateChangeRequestRow | null) ?? null;
}

async function hasOpenCancellationRequest(bookingId: string): Promise<boolean> {
  const { data } = await createServiceClient()
    .from('booking_cancellation_requests')
    .select('id')
    .eq('booking_id', bookingId)
    .eq('status', 'open')
    .maybeSingle();
  return Boolean(data?.id);
}

async function loadCheckInTime(propertyId: string): Promise<string> {
  const { data } = await createServiceClient()
    .from('properties')
    .select('settings')
    .eq('id', propertyId)
    .maybeSingle();
  const settings = (data?.settings ?? {}) as Record<string, unknown>;
  return str(settings.checkInTime) || '14:00';
}

/** The policy the booking was made under, not the property's current policy. */
export function readBookingPolicy(booking: BookingRow): CancellationPolicy | null {
  const snapshot = readCancellationPolicySnapshot(booking.cancellation_policy_snapshot);
  return snapshot?.policy ?? null;
}

export type DateChangeQuoteResult = DateChangeQuote & {
  available: boolean;
  conflictNights: string[];
  fingerprint: string;
};

/**
 * Server-side quote. Availability and the new stay price are computed here, so
 * the guest and the host always see the same numbers.
 */
export async function buildDateChangeQuote(input: {
  booking: BookingRow;
  newCheckInDate: string;
  newCheckOutDate: string;
  evaluatedAt?: string | null;
}): Promise<DateChangeQuoteResult> {
  const propertyId = str(input.booking.property_id);
  const bookingInput = dateChangeBookingInputFromRow(input.booking);
  const policy = readBookingPolicy(input.booking);
  const checkInTime = await loadCheckInTime(propertyId);

  let newStayTotalPhp: number | null = null;
  let available = false;
  let conflictNights: string[] = [];

  if (policy?.remedy === 'reschedule') {
    const pricing = await loadPropertyPricing(propertyId);
    const nights = occupiedStayNights(input.newCheckInDate, input.newCheckOutDate);
    newStayTotalPhp = computeDefaultBookingRateFromDefaults(
      new Date(`${input.newCheckInDate}T00:00:00+08:00`),
      new Date(`${input.newCheckOutDate}T00:00:00+08:00`),
      nights,
      pricing,
      pricing
    );
    const booked = new Set(
      await loadBookedDateKeys(propertyId, input.newCheckInDate, input.newCheckOutDate, {
        excludeBookingId: str(input.booking.id),
      })
    );
    conflictNights = occupiedNightKeys(input.newCheckInDate, input.newCheckOutDate).filter((night) =>
      booked.has(night)
    );
    available = conflictNights.length === 0;
  }

  const quote = computeDateChangeQuote({
    policy,
    booking: bookingInput,
    checkInTime,
    evaluatedAt: input.evaluatedAt ?? new Date().toISOString(),
    newCheckInDate: input.newCheckInDate,
    newCheckOutDate: input.newCheckOutDate,
    newStayTotalPhp,
  });

  return {
    ...quote,
    available,
    conflictNights,
    fingerprint: dateChangeQuoteFingerprint(
      quote,
      input.newCheckInDate,
      input.newCheckOutDate
    ),
  };
}

async function notifyOrganization(
  booking: BookingRow,
  organizationId: string | null,
  requestId: string
) {
  if (!organizationId) return;
  const propertyId = str(booking.property_id);
  const guestName = str(booking.primary_guest_name) || str(booking.guest_facebook_name) || 'A guest';
  await createNotification({
    organizationId,
    propertyId,
    type: 'booking_date_change_requested',
    title: 'Reschedule requested',
    body: `${guestName} asked to reschedule.`,
    bookingId: str(booking.id),
    metadata: { kind: 'date_change' },
    dedupeKey: `${str(booking.id)}:date_change_requested:${requestId}`,
  });
}

function toEmailBooking(booking: BookingRow) {
  return booking as unknown as Parameters<typeof sendDateChangeRequestHost>[0];
}

export async function createDateChangeRequest(input: {
  booking: BookingRow;
  newCheckInDate: string;
  newCheckOutDate: string;
  guestNote?: string | null;
  /** When the guest confirmed the reschedule terms. Stored with the quote they saw. */
  acknowledgedAt?: string | null;
  /** Fingerprint of the quote the guest reviewed and agreed to. */
  quoteFingerprint?: string | null;
  actor: ActorContext;
}): Promise<DateChangeRequestRow> {
  const booking = input.booking;
  const bookingId = str(booking.id);
  const propertyId = str(booking.property_id);
  if (await hasOpenCancellationRequest(bookingId)) {
    throw new DateChangeRequestError(
      'A cancellation request is already open. Withdraw it before changing dates.',
      'cancellation_request_open'
    );
  }

  const quote = await buildDateChangeQuote({
    booking,
    newCheckInDate: input.newCheckInDate,
    newCheckOutDate: input.newCheckOutDate,
  });
  if (!quote.allowed) {
    throw new DateChangeRequestError(
      'Those dates cannot be changed right now.',
      quote.blockReason ?? 'not_allowed'
    );
  }
  try {
    await assertStayWithinContract(propertyId, input.newCheckOutDate);
  } catch (err) {
    if (err instanceof PropertyLifecycleError && err.code === 'STAY_EXCEEDS_CONTRACT_END') {
      throw new DateChangeRequestError(err.message, 'outside_contract', 409);
    }
    throw err;
  }
  if (!quote.available) {
    throw new DateChangeRequestError(
      'Those dates are no longer available.',
      'dates_unavailable'
    );
  }
  const submittedFingerprint = str(input.quoteFingerprint);
  if (!submittedFingerprint || submittedFingerprint !== quote.fingerprint) {
    throw new DateChangeRequestError(
      'The reschedule terms changed. Review the updated terms and confirm again.',
      'quote_changed',
      409
    );
  }

  const sb = createServiceClient();
  const { data, error } = await sb
    .from('booking_change_requests')
    .insert({
      booking_id: bookingId,
      property_id: propertyId,
      kind: 'date_change',
      status: 'open',
      from_check_in: str(booking.check_in_date),
      from_check_out: str(booking.check_out_date),
      to_check_in: input.newCheckInDate,
      to_check_out: input.newCheckOutDate,
      quote: input.acknowledgedAt ? { ...quote, guestAcknowledgedAt: input.acknowledgedAt } : quote,
      guest_note: input.guestNote?.trim()?.slice(0, 500) || null,
    })
    .select(DATE_CHANGE_REQUEST_COLUMNS)
    .maybeSingle();

  if (error) {
    if (error.code === '23505') {
      const existing = await loadOpenDateChangeRequest(bookingId);
      if (existing) return existing;
    }
    console.error('[date-change] create failed:', error.message);
    throw new DateChangeRequestError('Could not create the request. Try again.', 'create_failed', 500);
  }

  await sb
    .from('guest_submissions')
    .update({ date_change_requested_at: new Date().toISOString() })
    .eq('id', bookingId);

  const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
  await notifyOrganization(booking, organizationId, String((data as DateChangeRequestRow).id));
  await logActivity({
    action: 'booking.date_change_requested',
    organizationId: organizationId ?? '',
    propertyId,
    actor: input.actor,
    targetType: 'booking',
    targetId: bookingId,
    targetLabel: str(booking.primary_guest_name) || null,
    metadata: {
      to_check_in: input.newCheckInDate,
      to_check_out: input.newCheckOutDate,
      quote_total: quote.newTotalPhp,
    },
  });

  try {
    await sendDateChangeRequestHost(toEmailBooking(booking), {
      newCheckIn: input.newCheckInDate,
      newCheckOut: input.newCheckOutDate,
      carriedPhp: quote.carriedPhp,
      feePhp: quote.feePhp,
      paidAgainPhp: quote.feesNotCarriedPhp + quote.parkingNotCarriedPhp,
      newBalancePhp: quote.newBalancePhp,
      guestNote: input.guestNote ?? null,
    });
    await sendDateChangeRequestGuest(toEmailBooking(booking), { state: 'received' });
  } catch (emailError) {
    console.error('[date-change] request emails failed (non-fatal):', emailError);
  }

  return data as DateChangeRequestRow;
}

async function resolveRequest(input: {
  requestId: string;
  bookingId: string;
  status: 'approved' | 'declined' | 'withdrawn' | 'expired' | 'superseded';
  actor: ActorContext | null;
  hostMessage?: string | null;
  approvedTotalPhp?: number | null;
  approvedFeePhp?: number | null;
}): Promise<DateChangeRequestRow | null> {
  const sb = createServiceClient();
  const resolvedAt = new Date().toISOString();
  const { data, error } = await sb
    .from('booking_change_requests')
    .update({
      status: input.status,
      resolved_at: resolvedAt,
      resolved_by: input.actor?.userId ?? null,
      ...(input.hostMessage !== undefined ? { host_message: input.hostMessage } : {}),
      ...(input.approvedTotalPhp !== undefined
        ? { approved_total_php: input.approvedTotalPhp }
        : {}),
      ...(input.approvedFeePhp !== undefined ? { approved_fee_php: input.approvedFeePhp } : {}),
    })
    .eq('id', input.requestId)
    .eq('booking_id', input.bookingId)
    .eq('status', 'open')
    .select(DATE_CHANGE_REQUEST_COLUMNS)
    .maybeSingle();
  if (error) {
    console.error('[date-change] resolve failed:', error.message);
    throw new DateChangeRequestError('Could not update the request. Try again.', 'update_failed', 500);
  }
  if (!data) return null;
  await sb
    .from('guest_submissions')
    .update({ date_change_requested_at: null })
    .eq('id', input.bookingId);
  return data as DateChangeRequestRow;
}

export async function withdrawDateChangeRequest(input: {
  bookingId: string;
  actor: ActorContext;
}): Promise<boolean> {
  const booking = await loadBooking(input.bookingId);
  const open = await loadOpenDateChangeRequest(input.bookingId);
  if (!open) return false;
  const resolved = await resolveRequest({
    requestId: open.id,
    bookingId: input.bookingId,
    status: 'withdrawn',
    actor: input.actor,
  });
  if (!resolved) return false;
  const propertyId = str(booking.property_id);
  const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
  if (organizationId) {
    await createNotification({
      organizationId,
      propertyId,
      type: 'booking_date_change_resolved',
      title: 'Reschedule withdrawn',
      body: `${str(booking.primary_guest_name) || 'The guest'} withdrew their reschedule request.`,
      bookingId: input.bookingId,
      metadata: { status: 'withdrawn' },
      dedupeKey: `${input.bookingId}:date_change_withdrawn:${resolved.id}`,
    });
    await logActivity({
      action: 'booking.date_change_withdrawn',
      organizationId,
      propertyId,
      actor: input.actor,
      targetType: 'booking',
      targetId: input.bookingId,
      targetLabel: str(booking.primary_guest_name) || null,
      metadata: { request_id: resolved.id },
    });
  }
  return true;
}

export async function declineDateChangeRequest(input: {
  bookingId: string;
  requestId: string;
  hostMessage: string;
  actor: ActorContext;
}): Promise<boolean> {
  const message = input.hostMessage.trim();
  if (!message) {
    throw new DateChangeRequestError('Add a message to the guest.', 'message_required', 400);
  }
  const booking = await loadBooking(input.bookingId);
  const resolved = await resolveRequest({
    requestId: input.requestId,
    bookingId: input.bookingId,
    status: 'declined',
    actor: input.actor,
    hostMessage: message.slice(0, 500),
  });
  if (!resolved) return false;

  const propertyId = str(booking.property_id);
  const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
  if (organizationId) {
    await logActivity({
      action: 'booking.date_change_declined',
      organizationId,
      propertyId,
      actor: input.actor,
      targetType: 'booking',
      targetId: input.bookingId,
      targetLabel: str(booking.primary_guest_name) || null,
      metadata: { request_id: resolved.id },
    });
  }
  try {
    await sendDateChangeRequestGuest(toEmailBooking(booking), {
      state: 'declined',
      hostMessage: message,
    });
  } catch (emailError) {
    console.error('[date-change] decline email failed (non-fatal):', emailError);
  }
  return true;
}

export async function approveDateChangeRequest(input: {
  bookingId: string;
  requestId: string;
  approvedTotalPhp?: number | null;
  hostMessage?: string | null;
  actor: ActorContext;
}): Promise<BookingRow> {
  const booking = await loadBooking(input.bookingId);
  const open = await loadOpenDateChangeRequest(input.bookingId);
  if (!open || open.id !== input.requestId) {
    throw new DateChangeRequestError('This request is no longer open.', 'not_open');
  }

  const quote = open.quote as Record<string, unknown>;
  const cap = quote.newTotalPhp == null ? null : Math.round(num(quote.newTotalPhp));
  if (cap == null && input.approvedTotalPhp != null) {
    throw new DateChangeRequestError(
      'This request has no quoted total to approve against.',
      'no_quote',
      400
    );
  }
  const requestedTotal =
    input.approvedTotalPhp == null ? cap : Math.round(Number(input.approvedTotalPhp));
  if (requestedTotal == null || !Number.isFinite(requestedTotal) || requestedTotal <= 0) {
    throw new DateChangeRequestError('Enter a valid new total.', 'invalid_total', 400);
  }
  if (cap != null && requestedTotal > cap) {
    throw new DateChangeRequestError(
      'The new total cannot be higher than the quote. Decline with a message instead.',
      'total_above_quote',
      400
    );
  }
  const approvedTotal = requestedTotal;
  const propertyId = str(booking.property_id);
  // Recompute the allocation from the booking's current payments, locked to the
  // request time and the approved total. A payment recorded after the request then
  // cannot change what carries over without changing the booked fee.
  const acknowledgedCarryRaw = Number(quote.carryPercent);
  const acknowledgedCarryPercent =
    Number.isFinite(acknowledgedCarryRaw) &&
    acknowledgedCarryRaw > 0 &&
    acknowledgedCarryRaw <= 100
      ? acknowledgedCarryRaw
      : null;
  const freshQuote = computeDateChangeQuote({
    policy: readBookingPolicy(booking),
    booking: dateChangeBookingInputFromRow(booking),
    checkInTime: await loadCheckInTime(propertyId),
    evaluatedAt: open.requested_at,
    carryPercentOverride: acknowledgedCarryPercent,
    newCheckInDate: open.to_check_in,
    newCheckOutDate: open.to_check_out,
    newStayTotalPhp: approvedTotal,
  });
  const effectiveQuote = freshQuote.allowed ? freshQuote : null;
  const reconciliation = effectiveQuote
    ? reconcileDateChangeApproval({
        quote: effectiveQuote,
        approvedTotalPhp: approvedTotal,
        downPayment: booking.down_payment as number | null | undefined,
        guestBalancePaid: booking.guest_balance_paid_amount as number | null | undefined,
        voucherDiscountPhp: freshQuote.voucherDiscountPhp,
      })
    : {
        approvedFeePhp:
          num(quote.feePhp) + num(quote.feesNotCarriedPhp) + num(quote.parkingNotCarriedPhp),
        paidAgainPhp: num(quote.feesNotCarriedPhp) + num(quote.parkingNotCarriedPhp),
        newBalancePhp: num(quote.newBalancePhp),
        voucherDiscountPhp: num(quote.voucherDiscountPhp),
        appliedCreditPhp: null as number | null,
        retainedExcessPhp: null as number | null,
        downPaymentPhp: null,
        guestBalancePaidPhp: null,
      };
  // Pet, additional and bundled parking money is not carried, so it is charged again as part
  // of the stored fee. That keeps the saved balance equal to the quoted one.
  const paidAgainPhp = reconciliation.paidAgainPhp;
  const storedFeePhp = reconciliation.approvedFeePhp;

  // Claim the request first. Two simultaneous approvals then cannot both move the
  // stay, double the change count, or send the guest two emails.
  const claimed = await resolveRequest({
    requestId: open.id,
    bookingId: input.bookingId,
    status: 'approved',
    actor: input.actor,
    hostMessage: input.hostMessage?.trim()?.slice(0, 500) || null,
    approvedTotalPhp: approvedTotal,
    approvedFeePhp: storedFeePhp,
  });
  if (!claimed) {
    throw new DateChangeRequestError('This request is already resolved.', 'already_resolved');
  }

  let updated: Record<string, unknown>;
  try {
    const result = await applyStayDateChange({
      booking,
      checkInDate: open.to_check_in,
      checkOutDate: open.to_check_out,
      actor: input.actor,
      approval: {
        approvedTotalPhp: approvedTotal,
        approvedFeePhp: storedFeePhp,
        requestId: open.id,
        appliedCreditPhp: reconciliation.appliedCreditPhp,
        retainedExcessPhp: reconciliation.retainedExcessPhp,
      },
    });
    updated = result.booking;
  } catch (err) {
    // Put the request back so the host can retry or decline after a date conflict.
    const sb = createServiceClient();
    await sb
      .from('booking_change_requests')
      .update({
        status: 'open',
        resolved_at: null,
        resolved_by: null,
        approved_total_php: null,
        approved_fee_php: null,
      })
      .eq('id', open.id)
      .eq('status', 'approved');
    await sb
      .from('guest_submissions')
      .update({ date_change_requested_at: open.requested_at })
      .eq('id', input.bookingId);
    if (err instanceof StayDateChangeError) {
      if (err.code === 'BOOKING_DATE_CONFLICT') {
        throw new DateChangeRequestError(
          'Those dates are no longer available. Decline with a message instead.',
          'dates_unavailable'
        );
      }
      if (err.code === 'not_reschedulable' || err.code === 'invalid_dates') {
        // The booking moved on (advanced, cancelled, or past check-in) before the
        // host answered. Close the request so it cannot sit open forever.
        await closeOpenDateChangeRequest({ bookingId: input.bookingId, status: 'superseded' });
        throw new DateChangeRequestError(
          'This booking can no longer be rescheduled. The request was closed.',
          'not_reschedulable'
        );
      }
      if (err.code === 'STATUS_CONFLICT') {
        throw new DateChangeRequestError(
          'The booking changed while you were working. Refresh and try again.',
          'status_conflict'
        );
      }
    }
    throw err;
  }

  const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
  if (organizationId) {
    await logActivity({
      action: 'booking.date_change_approved',
      organizationId,
      propertyId,
      actor: input.actor,
      targetType: 'booking',
      targetId: input.bookingId,
      targetLabel: str(booking.primary_guest_name) || null,
      metadata: {
        request_id: open.id,
        approved_total_php: approvedTotal,
        fee_php: storedFeePhp,
      },
    });
  }

  try {
    await sendDateChangeRequestGuest(toEmailBooking(updated), {
      state: 'approved',
      newCheckIn: open.to_check_in,
      newCheckOut: open.to_check_out,
      carriedPhp: effectiveQuote ? effectiveQuote.carriedPhp : num(quote.carriedPhp),
      feePhp: effectiveQuote ? effectiveQuote.feePhp : num(quote.feePhp),
      paidAgainPhp,
      newBalancePhp: reconciliation.newBalancePhp,
      hostMessage: input.hostMessage ?? null,
    });
  } catch (emailError) {
    console.error('[date-change] approval email failed (non-fatal):', emailError);
  }

  return updated;
}

/**
 * Close an open request without a guest decision. A guest cancellation
 * withdraws it; a host cancellation or reschedule supersedes it.
 */
export async function closeOpenDateChangeRequest(input: {
  bookingId: string;
  status: 'withdrawn' | 'superseded';
  actor?: ActorContext | null;
}): Promise<boolean> {
  const open = await loadOpenDateChangeRequest(input.bookingId);
  if (!open) return false;
  const resolved = await resolveRequest({
    requestId: open.id,
    bookingId: input.bookingId,
    status: input.status,
    actor: input.actor ?? null,
  });
  return Boolean(resolved);
}

/**
 * Requests expire at check-in. Called by the refund cron and the trip read path.
 * Bookings already cancelled have their request superseded, never expired.
 */
export async function expireStaleDateChangeRequests(): Promise<number> {
  const sb = createServiceClient();
  const { data } = await sb
    .from('booking_change_requests')
    .select(
      'id, booking_id, property_id, guest_submissions!inner(check_in_date, check_in_time, status)'
    )
    .eq('status', 'open')
    .limit(500);

  let expired = 0;
  const now = new Date();
  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    const booking = row.guest_submissions as Record<string, unknown> | undefined;
    if (!booking) continue;
    const bookingId = str(row.booking_id);
    const status = str(booking.status);
    if (status === 'CANCELLED') {
      await closeOpenDateChangeRequest({ bookingId, status: 'superseded' });
      continue;
    }
    const checkIn = manilaCheckInInstant(
      str(booking.check_in_date),
      str(booking.check_in_time)
    );
    if (!checkIn || now.getTime() < checkIn.getTime()) continue;

    const propertyId = str(row.property_id);
    const resolved = await resolveRequest({
      requestId: str(row.id),
      bookingId,
      status: 'expired',
      actor: null,
    });
    if (!resolved) continue;
    expired += 1;

    const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
    if (organizationId) {
      await createNotification({
        organizationId,
        propertyId,
        type: 'booking_date_change_resolved',
        title: 'Reschedule expired',
        body: 'The guest did not get a decision before check-in, so the original dates stayed booked.',
        bookingId,
        metadata: { status: 'expired' },
        dedupeKey: `${bookingId}:date_change_expired:${str(row.id)}`,
      });
      await logActivity({
        action: 'booking.date_change_expired',
        organizationId,
        propertyId,
        actor: buildActorContext('cron', { cron: 'cancellation-refund-cron' }),
        targetType: 'booking',
        targetId: bookingId,
        targetLabel: str(booking.primary_guest_name) || null,
        metadata: { request_id: str(row.id) },
      });
    }
    try {
      // The nested select is intentionally small; reload the full row so the email
      // context (guest email, unit label, trip links) is complete.
      const fullBooking = await loadBooking(bookingId);
      await sendDateChangeRequestGuest(toEmailBooking(fullBooking), { state: 'expired' });
    } catch (emailError) {
      console.error('[date-change] expiry email failed (non-fatal):', emailError);
    }
  }
  return expired;
}

/** Trip page block: allowed state, deadline, window, change count, open/last request. */
export async function buildGuestDateChangePayload(input: {
  booking: BookingRow;
  checkInTime: string;
}): Promise<Record<string, unknown>> {
  const booking = input.booking;
  const bookingId = str(booking.id);
  const policy = readBookingPolicy(booking);
  const display = resolveCancellationPolicyDisplay(policy);
  const open = await loadOpenDateChangeRequest(bookingId);
  const last = open ?? (await loadLastDateChangeRequest(bookingId));

  const currentCheckIn = str(booking.check_in_date);
  const currentCheckOut = str(booking.check_out_date);
  // Quote with the current dates only to learn the deadline/window, without pricing.
  const probe = computeDateChangeQuote({
    policy,
    booking: dateChangeBookingInputFromRow(booking),
    checkInTime: input.checkInTime,
    newCheckInDate: currentCheckIn,
    newCheckOutDate: currentCheckOut,
    newStayTotalPhp: null,
  });
  const sameDatesBlocked = probe.blockReason === 'same_dates';

  return {
    enabled: display.remedy === 'reschedule',
    windowEndYmd: probe.windowEndYmd,
    windowDays: probe.windowDays,
    rescheduleFeePhp: display.rescheduleFeePhp ?? 0,
    changesUsed: probe.changesUsed,
    maxChanges: probe.maxChanges,
    deadlines: probe.deadlines.map((deadline) => ({
      daysBefore: deadline.daysBefore,
      refundPercent: deadline.refundPercent,
      deadlineIso: deadline.deadlineIso,
    })),
    // `probe` compares the current dates to themselves; treat that as allowed and
    // let the quote endpoint decide for real dates.
    allowed: probe.allowed || sameDatesBlocked,
    blockReason: sameDatesBlocked ? null : probe.blockReason,
    request: last
      ? {
          id: last.id,
          status: last.status,
          fromCheckIn: last.from_check_in,
          fromCheckOut: last.from_check_out,
          toCheckIn: last.to_check_in,
          toCheckOut: last.to_check_out,
          guestNote: last.guest_note,
          hostMessage: last.host_message,
          requestedAt: last.requested_at,
          approvedTotalPhp: last.approved_total_php,
          approvedFeePhp: last.approved_fee_php,
        }
      : null,
  };
}

/** One reminder after a day, so a request cannot sit unseen in the list. */
export async function remindStaleDateChangeRequests(): Promise<number> {
  const sb = createServiceClient();
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { data } = await sb
    .from('booking_change_requests')
    .select('id, booking_id, property_id, requested_at, guest_submissions(primary_guest_name)')
    .eq('status', 'open')
    .lt('requested_at', cutoff)
    .limit(500);

  let reminded = 0;
  for (const row of (data ?? []) as Array<Record<string, unknown>>) {
    const propertyId = str(row.property_id);
    const organizationId = await resolveOrganizationIdForProperty(propertyId).catch(() => null);
    if (!organizationId) continue;
    const bookingId = str(row.booking_id);
    const guest = row.guest_submissions as Record<string, unknown> | undefined;
    const guestName = str(guest?.primary_guest_name) || 'A guest';
    await createNotification({
      organizationId,
      propertyId,
      type: 'booking_date_change_requested',
      title: 'Reschedule still waiting',
      body: `${guestName} is waiting for your answer on new dates.`,
      bookingId,
      metadata: { request_id: str(row.id) },
      dedupeKey: `${bookingId}:date_change_reminder:${str(row.id)}`,
    });
    reminded += 1;
  }
  return reminded;
}
