/**
 * guest-date-change-request — create or withdraw a guest date change request.
 *
 * POST { bookingId, accessToken?, action: 'create' | 'withdraw', checkIn?, checkOut?, guestNote?, acknowledged?, quoteFingerprint? }
 * The server recomputes the quote and ignores any amount the client sends.
 */

import { buildActorContext } from '../_shared/activityLog.ts';
import {
  createDateChangeRequest,
  DateChangeRequestError,
  withdrawDateChangeRequest,
} from '../_shared/dateChangeService.ts';
import { DatabaseService } from '../_shared/databaseService.ts';
import { authorizeGuestTripAccess } from '../_shared/guestTripAccess.ts';
import { jsonError, jsonResponse, jsonSuccess, readJsonBody, requireHttpMethod } from '../_shared/httpResponse.ts';
import { parseStayYmd } from '../_shared/dateChangeQuote.ts';
import { publicGetRateLimitGate } from '../_shared/publicEndpointRateLimit.ts';
import { tryGetAuthenticatedUser } from '../_shared/orgAuth.ts';
import { rateLimitGate } from '../_shared/rateLimit.ts';
import { servePublic } from '../_shared/serveEdge.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

servePublic('guest-date-change-request', async (req) => {
  requireHttpMethod(req, 'POST');
  const body = await readJsonBody(req);
  const bookingId = String(body.bookingId ?? '').trim();
  if (!UUID_RE.test(bookingId)) return jsonError(req, 'Booking not found', 404);

  const user = await tryGetAuthenticatedUser(req);
  // Cap anonymous traffic per IP before any booking read. The per-booking key below
  // alone lets a caller rotate booking ids to bypass the limit.
  const ipLimited = await publicGetRateLimitGate(req, 'guest-date-change-request', { maxPerMin: 30 }, user);
  if (ipLimited) return ipLimited;
  const limited = await rateLimitGate(req, {
    scope: 'guest-date-change-request',
    identity: `${user?.id ?? 'anon'}:${bookingId}`,
    limit: 5,
    windowSec: 300,
  });
  if (limited) return limited;

  const booking = await DatabaseService.getBookingById(bookingId);
  if (!booking || booking.parking_id) return jsonError(req, 'Booking not found', 404);

  const access = await authorizeGuestTripAccess({
    booking,
    accessToken: typeof body.accessToken === 'string' ? body.accessToken : null,
    user,
  });
  if (!access.ok) {
    return jsonError(
      req,
      access.reason === 'sign_in_required'
        ? 'Sign in with the email you booked with.'
        : 'Booking not found',
      access.reason === 'sign_in_required' ? 401 : 404
    );
  }

  const actor = buildActorContext(
    'public_form',
    {
      guest: {
        name: String(booking.primary_guest_name ?? '').trim() || null,
        email: String(booking.guest_email ?? '').trim() || null,
      },
    },
    req
  );

  try {
    if (body.action === 'withdraw') {
      const withdrawn = await withdrawDateChangeRequest({ bookingId, actor });
      if (!withdrawn) return jsonError(req, 'No open request to withdraw.', 404);
      return jsonSuccess(req, { withdrawn: true });
    }

    const checkIn = String(body.checkIn ?? '').trim();
    const checkOut = String(body.checkOut ?? '').trim();
    if (
      !YMD_RE.test(checkIn) ||
      !YMD_RE.test(checkOut) ||
      !parseStayYmd(checkIn) ||
      !parseStayYmd(checkOut)
    ) {
      return jsonError(req, 'checkIn and checkOut must be real YYYY-MM-DD dates', 400);
    }
    if (body.acknowledged !== true) {
      return jsonError(req, 'Confirm the reschedule terms before sending your request.', 400);
    }
    const guestNote = typeof body.guestNote === 'string' ? body.guestNote.trim() : '';
    const quoteFingerprint =
      typeof body.quoteFingerprint === 'string' ? body.quoteFingerprint.trim() : '';

    const request = await createDateChangeRequest({
      booking: booking as unknown as Record<string, unknown>,
      newCheckInDate: checkIn,
      newCheckOutDate: checkOut,
      guestNote: guestNote || null,
      acknowledgedAt: new Date().toISOString(),
      quoteFingerprint,
      actor,
    });
    return jsonSuccess(req, { request });
  } catch (err) {
    if (err instanceof DateChangeRequestError) {
      return jsonResponse(
        req,
        { success: false, error: err.code, message: err.message },
        err.status
      );
    }
    console.error('[guest-date-change-request] failed:', err);
    return jsonError(req, 'Could not send the request. Try again.', 500);
  }
});
