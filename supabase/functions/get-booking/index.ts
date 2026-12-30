/**
 * get-booking — single-booking read for hosts (and the AI assistant slim card).
 *
 * Auth matches list-bookings: JWT + property / parking / org scope via edge checks
 * (platform admin included). Service-role DB read bypasses RLS so detail no longer
 * depends on browser PostgREST membership helpers.
 *
 * Query:
 *   booking_id (required)
 *   property_id | parking_id | org_id | org_slug (one scope required)
 *   format=row → full guest_submissions row as `data` (booking detail UI)
 *   (default) → slim booking_card fields for assistant / legacy callers
 *
 * activity-log: N/A — read only
 */

import { redactBookingForPermissions } from '../_shared/bookingPayload.ts';
import { computeTotalGuestBalanceFromBooking } from '../_shared/totalGuestBalance.ts';
import { internalError, jsonError, jsonSuccess } from '../_shared/httpResponse.ts';
import { markParkingPaymentsUnderReview } from '../_shared/manualPaymentDetails.ts';
import { createServiceClient, verifyParkingTeamAccess } from '../_shared/orgAuth.ts';
import {
  listPropertyIdsForOrganization,
  readOrgIdFromUrl,
  readOrgSlugFromUrl,
  readPropertyIdFromUrl,
  resolveOrgAccessContext,
  resolveScopedPropertyAccess,
} from '../_shared/propertyScope.ts';
import { serveAuthenticated } from '../_shared/serveEdge.ts';

function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

type LoadedBooking = Record<string, unknown> & {
  id: string;
  property_id: string | null;
  parking_id: string | null;
  parking_request_organization_id?: string | null;
  primary_guest_name?: string | null;
  status?: string | null;
  parking_broadcast_expires_at?: string | null;
  check_in_date?: string | null;
  check_out_date?: string | null;
  guest_balance_paid_amount?: unknown;
};

async function loadBookingById(bookingId: string): Promise<LoadedBooking | null> {
  const sb = createServiceClient();
  const { data, error } = await sb
    .from('guest_submissions')
    .select('*')
    .eq('id', bookingId)
    .maybeSingle();
  if (error || !data) return null;
  return data as LoadedBooking;
}

/** This parking's answer to the broadcast; null when it was never offered the booking. */
async function broadcastOffer(
  bookingId: string,
  parkingId: string
): Promise<{ response: string | null; failed: boolean }> {
  const { data, error } = await createServiceClient()
    .from('parking_booking_broadcasts')
    .select('response')
    .eq('booking_id', bookingId)
    .eq('parking_id', parkingId)
    .maybeSingle();
  if (error) {
    console.error('[get-booking] parking broadcast lookup failed:', error.message);
    return { response: null, failed: true };
  }
  return { response: data?.response ?? null, failed: false };
}

/** What a parking that no longer has a live offer may see: enough to say so, no guest details. */
function pastOfferSummary(booking: LoadedBooking) {
  const { id, status, check_in_date, check_out_date } = booking;
  return { id, status, check_in_date, check_out_date, offer_closed: true };
}

/** Same deadline rule as the claim RPC: the row can still say pending until the expiry cron runs. */
function isOfferOpen(booking: LoadedBooking, response: string): boolean {
  if (response !== 'pending' || booking.status !== 'PENDING_HOST_ACCEPTANCE') return false;
  const expiresAt = booking.parking_broadcast_expires_at;
  return !expiresAt || Date.parse(expiresAt) > Date.now();
}

serveAuthenticated('get-booking', async (req) => {
  if (req.method !== 'GET') {
    return jsonError(req, 'Method not allowed', 405);
  }

  const url = new URL(req.url);
  const bookingId = url.searchParams.get('booking_id')?.trim();
  if (!bookingId) {
    return jsonError(req, 'booking_id is required', 400);
  }

  const wantFullRow = url.searchParams.get('format')?.trim() === 'row';
  const explicitPropertyId = readPropertyIdFromUrl(url);
  const explicitParkingId = url.searchParams.get('parking_id')?.trim() || null;
  const orgSlug = readOrgSlugFromUrl(url);
  const orgId = readOrgIdFromUrl(url);

  let booking: LoadedBooking | null = null;
  let propertyIdForMeta: string | null = null;
  /** Effective leaves for this request; null when the scope cannot state them (org). */
  let callerPermissions: string[] | null = null;

  if (explicitPropertyId) {
    const { property, permissions } = await resolveScopedPropertyAccess(
      req,
      'bookings:view',
      explicitPropertyId
    );
    propertyIdForMeta = property.id;
    callerPermissions = permissions;
    booking = await loadBookingById(bookingId);
    if (!booking || booking.property_id !== property.id) {
      return jsonError(req, 'Booking not found', 404);
    }
  } else if (explicitParkingId) {
    const access = await verifyParkingTeamAccess(req, explicitParkingId, 'bookings:view');
    callerPermissions = access.permissions;
    booking = await loadBookingById(bookingId);
    if (!booking) {
      return jsonError(req, 'Booking not found', 404);
    }
    if (booking.parking_id !== explicitParkingId) {
      // A booking with a property or another parking is out of scope whatever the lookup said.
      if (booking.parking_id != null || booking.property_id != null) {
        return jsonError(req, 'Booking not found', 404);
      }
      // Read after the booking: a claim or decline that lands in between then shows as closed.
      const offer = await broadcastOffer(bookingId, explicitParkingId);
      if (offer.failed) {
        throw internalError('Could not verify parking access');
      }
      if (offer.response == null) {
        return jsonError(req, 'Booking not found', 404);
      }
      if (!isOfferOpen(booking, offer.response)) {
        return jsonSuccess(req, pastOfferSummary(booking));
      }
    }
  } else if (orgSlug || orgId) {
    const ctx = await resolveOrgAccessContext(req, 'org.bookings:view');
    booking = await loadBookingById(bookingId);
    if (!booking) {
      return jsonError(req, 'Booking not found', 404);
    }

    if (booking.property_id) {
      const orgPropertyIds = await listPropertyIdsForOrganization(ctx.org.id);
      if (!orgPropertyIds.includes(booking.property_id)) {
        return jsonError(req, 'Booking not found in organization', 404);
      }
      propertyIdForMeta = booking.property_id;
    } else if (booking.parking_id) {
      const sb = createServiceClient();
      const { data: parking, error } = await sb
        .from('parkings')
        .select('id, organization_id')
        .eq('id', booking.parking_id)
        .maybeSingle();
      if (error || !parking || parking.organization_id !== ctx.org.id) {
        return jsonError(req, 'Booking not found in organization', 404);
      }
    } else if (booking.parking_request_organization_id === ctx.org.id) {
      // broadcast pre-claim for this org
    } else {
      return jsonError(req, 'Booking not found in organization', 404);
    }
  } else {
    return jsonError(req, 'property_id, parking_id, org_id, or org_slug is required', 400);
  }

  if (!booking) {
    return jsonError(req, 'Booking not found', 404);
  }

  if (wantFullRow) {
    const [row] = await markParkingPaymentsUnderReview([booking]);
    // Property-scope owners and platform admins carry the full catalog, so this is a no-op for them.
    return jsonSuccess(
      req,
      callerPermissions ? redactBookingForPermissions(row, callerPermissions) : row
    );
  }

  const metaPropertyId = propertyIdForMeta ?? booking.property_id;
  const sb = createServiceClient();
  const { data: property } = metaPropertyId
    ? await sb.from('properties').select('id, name').eq('id', metaPropertyId).maybeSingle()
    : { data: null };

  const totalDue = computeTotalGuestBalanceFromBooking(booking);
  const balanceDue = totalDue === null ? null : totalDue - num(booking.guest_balance_paid_amount);

  return jsonSuccess(req, {
    bookingId: booking.id,
    guestName: booking.primary_guest_name ?? '',
    status: booking.status,
    checkIn: booking.check_in_date,
    checkOut: booking.check_out_date,
    propertyId: metaPropertyId,
    propertyName: property?.name ?? '',
    balanceDue,
  });
});
