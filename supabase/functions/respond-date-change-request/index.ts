/**
 * respond-date-change-request — host approves or declines a guest date change.
 *
 * POST { bookingId, requestId, action: 'approve' | 'decline', approvedTotalPhp?, hostMessage? }
 * Approve re-checks availability, keeps paid money, and returns the booking to
 * PENDING_REVIEW so pricing and documents are redone for the new dates.
 */

import { buildActorContext } from '../_shared/activityLog.ts';
import {
  approveDateChangeRequest,
  DATE_CHANGE_REQUEST_COLUMNS,
  DateChangeRequestError,
  declineDateChangeRequest,
} from '../_shared/dateChangeService.ts';
import { DatabaseService } from '../_shared/databaseService.ts';
import { jsonError, jsonSuccess, readJsonBody, requireHttpMethod } from '../_shared/httpResponse.ts';
import { createServiceClient } from '../_shared/orgAuth.ts';
import { PropertyLifecycleError } from '../_shared/propertyLifecycle.ts';
import {
  resolveScopedPropertyAccess,
  verifyBookingBelongsToProperty,
} from '../_shared/propertyScope.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

serveAuthenticated('respond-date-change-request', async (req) => {
  requireHttpMethod(req, 'POST');
  const propertyAccess = await resolveScopedPropertyAccess(req, 'bookings.detail.stay:edit');
  const propertyId = propertyAccess.property.id;
  const body = await readJsonBody(req);

  const bookingId = String(body.bookingId ?? '').trim();
  const requestId = String(body.requestId ?? '').trim();
  const action = body.action === 'decline' ? 'decline' : 'approve';
  if (!bookingId || !requestId) return jsonError(req, 'bookingId and requestId are required');

  await verifyBookingBelongsToProperty(bookingId, propertyId);

  const booking = await DatabaseService.getBookingById(bookingId);
  if (!booking) return jsonError(req, 'Booking not found', 404);

  const { data: request } = await createServiceClient()
    .from('booking_change_requests')
    .select(DATE_CHANGE_REQUEST_COLUMNS)
    .eq('id', requestId)
    .eq('booking_id', bookingId)
    .maybeSingle();
  if (!request) return jsonError(req, 'Date change request not found', 404);
  if (request.status !== 'open') return jsonError(req, 'This request is already resolved.', 409);

  const actor = buildActorContext('dashboard', { propertyAccess }, req);
  const hostMessage = typeof body.hostMessage === 'string' ? body.hostMessage.trim() : '';

  try {
    if (action === 'decline') {
      if (!hostMessage) return jsonError(req, 'Add a message so the guest knows why.');
      const declined = await declineDateChangeRequest({
        bookingId,
        requestId,
        hostMessage,
        actor,
      });
      if (!declined) return jsonError(req, 'This request is already resolved.', 409);
      return jsonSuccess(req, { declined: true });
    }

    const approvedRaw = body.approvedTotalPhp;
    const approvedTotalPhp =
      approvedRaw === null || approvedRaw === undefined || approvedRaw === ''
        ? null
        : Number(approvedRaw);
    if (approvedTotalPhp != null && !Number.isFinite(approvedTotalPhp)) {
      return jsonError(req, 'New total must be a valid amount');
    }

    const updated = await approveDateChangeRequest({
      bookingId,
      requestId,
      approvedTotalPhp,
      hostMessage: hostMessage || null,
      actor,
    });
    return jsonSuccess(req, { approved: true, booking: updated });
  } catch (err) {
    if (err instanceof DateChangeRequestError) {
      return jsonError(req, err.message, err.status);
    }
    if (err instanceof PropertyLifecycleError && err.code === 'STAY_EXCEEDS_CONTRACT_END') {
      return jsonError(req, err.message, 409);
    }
    console.error('[respond-date-change-request] failed:', err);
    return jsonError(req, 'Could not update the request. Try again.', 500);
  }
});
