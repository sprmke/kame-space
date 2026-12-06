/**
 * guest-date-change-quote — read-only quote for moving a stay.
 *
 * GET ?bookingId=<uuid>&access=<token>&checkIn=YYYY-MM-DD&checkOut=YYYY-MM-DD
 * Auth: booking access token for this booking, or the signed-in guest who owns it.
 * Public reads are rate limited per booking and per IP (calendar scraping).
 */

import {
  buildDateChangeQuote,
  DateChangeRequestError,
} from '../_shared/dateChangeService.ts';
import { parseStayYmd } from '../_shared/dateChangeQuote.ts';
import { DatabaseService } from '../_shared/databaseService.ts';
import { authorizeGuestTripAccess } from '../_shared/guestTripAccess.ts';
import { jsonError, jsonSuccess, requireHttpMethod } from '../_shared/httpResponse.ts';
import { tryGetAuthenticatedUser } from '../_shared/orgAuth.ts';
import { publicGetRateLimitGate } from '../_shared/publicEndpointRateLimit.ts';
import { servePublic } from '../_shared/serveEdge.ts';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const YMD_RE = /^\d{4}-\d{2}-\d{2}$/;

servePublic('guest-date-change-quote', async (req) => {
  requireHttpMethod(req, 'GET');

  const user = await tryGetAuthenticatedUser(req);
  const url = new URL(req.url);
  const bookingId = (url.searchParams.get('bookingId') ?? '').trim();
  if (!UUID_RE.test(bookingId)) return jsonError(req, 'Booking not found', 404);

  const limited = await publicGetRateLimitGate(req, 'guest-date-change-quote', { maxPerMin: 30 }, user);
  if (limited) return limited;

  const booking = await DatabaseService.getBookingById(bookingId);
  if (!booking || !booking.property_id || booking.parking_id) {
    return jsonError(req, 'Booking not found', 404);
  }

  const access = await authorizeGuestTripAccess({
    booking,
    accessToken: url.searchParams.get('access'),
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

  const checkIn = (url.searchParams.get('checkIn') ?? '').trim();
  const checkOut = (url.searchParams.get('checkOut') ?? '').trim();
  if (
    !YMD_RE.test(checkIn) ||
    !YMD_RE.test(checkOut) ||
    !parseStayYmd(checkIn) ||
    !parseStayYmd(checkOut)
  ) {
    return jsonError(req, 'checkIn and checkOut must be real YYYY-MM-DD dates', 400);
  }

  try {
    const quote = await buildDateChangeQuote({
      booking: booking as unknown as Record<string, unknown>,
      newCheckInDate: checkIn,
      newCheckOutDate: checkOut,
    });
    return jsonSuccess(req, { quote });
  } catch (err) {
    if (err instanceof DateChangeRequestError) {
      return jsonError(req, err.message, err.status);
    }
    console.error('[guest-date-change-quote] failed:', err);
    return jsonError(req, 'Could not quote those dates. Try again.', 500);
  }
});
