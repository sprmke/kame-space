import type { Page, Route } from '@playwright/test';

import {
  GUEST_FORM_PROPERTY_SLUG,
  installGuestFormMocks,
} from '../../guest-form/shared/guestFormHarness';
import { guestTripMock } from '../../guest-form/shared/guestTripMock';
import { createParkingFlowState } from '../../parking/shared/parkingFlowHarness';
import {
  PROPERTY_BOOKING_ID,
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../../parking/shared/propertyBookingParkingHarness';
import { seedSupabaseAuthSession } from '../../../shared/authSeam';

/**
 * One mutable booking shared by a guest page and a host page, so a recorded tour can show
 * the guest asking to reschedule and the host seeing and resolving that same request.
 *
 * The guest side reuses the `guest-form` fixtures (`GUEST_FORM_PROPERTY_SLUG`); the host side
 * reuses the `parking` property/booking fixtures (`PROPERTY_BOOKING_ID`). They are different
 * underlying rows, so this state keeps the guest name, dates and money consistent across both
 * so the recording reads as one booking.
 */

export const TOUR_GUEST_BOOKING_ID = 'reschedule-tour-booking-001';
export const TOUR_GUEST_NAME = 'Maria Santos';
export const TOUR_FROM_CHECK_IN = '2026-12-10';
export const TOUR_FROM_CHECK_OUT = '2026-12-12';

function addDaysYmd(ymd: string, days: number): string {
  const [year, month, day] = ymd.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function tourWindowEndYmd(windowDays: number): string | null {
  return windowDays > 0 ? addDaysYmd(TOUR_FROM_CHECK_IN, windowDays) : null;
}
export const tourPaths = {
  guestTrip: `/properties/${GUEST_FORM_PROPERTY_SLUG}/trip?bookingId=${TOUR_GUEST_BOOKING_ID}`,
  hostBookingDetail: propertyBookingParkingPaths.bookingDetail,
};

export type TourRequest = {
  id: string;
  status: 'open' | 'approved' | 'declined';
  fromCheckIn: string;
  fromCheckOut: string;
  toCheckIn: string;
  toCheckOut: string;
  guestNote: string | null;
  hostMessage: string | null;
  requestedAt: string;
  approvedTotalPhp: number | null;
  approvedFeePhp: number | null;
  quote: Record<string, unknown>;
  guestAcknowledgedAt: string | null;
};

export type RescheduleTourOptions = {
  /** `0` means any date, no limit. Matches `rescheduleWindowDays`. */
  windowDays: number;
  /** Flat reschedule fee in pesos, on top of any percent fee. */
  rescheduleFeePhp: number;
  /** How many reschedules this booking has already used. `1` blocks a further one. */
  changesUsed: number;
};

export type RescheduleTourState = {
  options: RescheduleTourOptions;
  request: TourRequest | null;
  nextRequestSeq: number;
};

export function createRescheduleTourState(
  overrides: Partial<RescheduleTourOptions> = {}
): RescheduleTourState {
  return {
    options: { windowDays: 180, rescheduleFeePhp: 0, changesUsed: 0, ...overrides },
    request: null,
    nextRequestSeq: 1,
  };
}

async function fulfillJson(route: Route, body: unknown, status = 200) {
  await route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
}

function quoteForNewDates(
  state: RescheduleTourState,
  toCheckIn: string,
  toCheckOut: string
): Record<string, unknown> {
  const flatFee = state.options.rescheduleFeePhp;
  const windowEndYmd = tourWindowEndYmd(state.options.windowDays);
  const outsideWindow = Boolean(windowEndYmd && toCheckIn > windowEndYmd);
  return {
    allowed: !outsideWindow,
    blockReason: outsideWindow ? 'outside_window' : null,
    available: true,
    conflictNights: [],
    fingerprint: `tour-quote-${toCheckIn}-${toCheckOut}`,
    carryPercent: outsideWindow ? 0 : 100,
    carriedPhp: outsideWindow ? 0 : 2000,
    flatFeePhp: outsideWindow ? 0 : flatFee,
    feePhp: outsideWindow ? 0 : flatFee,
    feesNotCarriedPhp: outsideWindow ? 0 : 500,
    parkingNotCarriedPhp: outsideWindow ? 0 : 200,
    currentTotalPhp: 10000,
    newTotalPhp: outsideWindow ? null : 12000,
    newBalancePhp: outsideWindow ? 0 : 10000 + flatFee,
    notRefundedPhp: 0,
    nightsBefore: 2,
    nightsAfter: 2,
    windowEndYmd,
    toCheckIn,
    toCheckOut,
    warnings: [],
  };
}

/** `get-guest-trip` payload reflecting the shared tour state, built on the shared fixture. */
function guestTripPayload(state: RescheduleTourState) {
  const req = state.request;
  const blocked = state.options.changesUsed >= 1;
  const base = guestTripMock({
    bookingId: TOUR_GUEST_BOOKING_ID,
    status: req?.status === 'approved' ? 'PENDING_DOCUMENTS' : 'PENDING_DOCUMENTS',
  });
  return {
    ...base,
    stay: {
      ...base.stay,
      checkInDate: req?.status === 'approved' ? req.toCheckIn : TOUR_FROM_CHECK_IN,
      checkOutDate: req?.status === 'approved' ? req.toCheckOut : TOUR_FROM_CHECK_OUT,
      adults: 2,
      guestNames: [TOUR_GUEST_NAME],
    },
    pet: { name: 'Mochi', type: 'Dog' },
    payment: {
      ...base.payment,
      ratesConfirmed: true,
      bookingRate: 10000,
      downPayment: 2000,
      securityDeposit: 0,
      petFee: 300,
      additionalFee: 100,
      totalBalance: 8000,
      amountDue: 8000,
    },
    cancellation: {
      ...base.cancellation,
      policy: {
        ...base.cancellation.policy,
        title: 'Reschedulable',
        description:
          'No refunds. Free to reschedule until 3 days before check-in, no rescheduling after that. Pet, parking and extra fees are paid again for the new dates.',
        shortLabel: 'Reschedulable',
        timeline: [{ daysBefore: 3, refundPercent: 100, label: '3 days before check-in' }],
        fallbackRefundPercent: 0,
        remedy: 'reschedule' as const,
        windowDays: state.options.windowDays,
        rescheduleFeePhp: state.options.rescheduleFeePhp,
      },
      nonRefundable: true,
      outcome: {
        ...base.cancellation.outcome,
        amountPaidPhp: 2100,
        retainedPhp: 2100,
        appliedRule: { kind: 'date_change_policy', label: 'No refund under the reschedule policy' },
      },
      canCancel: true,
      canRequest: false,
    },
    dateChange: {
      enabled: true,
      windowEndYmd: tourWindowEndYmd(state.options.windowDays),
      windowDays: state.options.windowDays,
      rescheduleFeePhp: state.options.rescheduleFeePhp,
      changesUsed: state.options.changesUsed,
      maxChanges: 1,
      deadlines: [{ daysBefore: 3, refundPercent: 100, deadlineIso: '2026-12-07T06:00:00.000Z' }],
      allowed: !blocked,
      blockReason: blocked ? 'change_used' : null,
      request: req
        ? {
            id: req.id,
            status: req.status,
            fromCheckIn: req.fromCheckIn,
            fromCheckOut: req.fromCheckOut,
            toCheckIn: req.toCheckIn,
            toCheckOut: req.toCheckOut,
            guestNote: req.guestNote,
            hostMessage: req.hostMessage,
            requestedAt: req.requestedAt,
            approvedTotalPhp: req.approvedTotalPhp,
            approvedFeePhp: req.approvedFeePhp,
          }
        : null,
    },
  };
}

/**
 * Guest-side mocks for the reschedule tour: trip page, quote, create/withdraw request.
 * Call once per guest `page`, before any `page.goto`.
 */
export async function installGuestRescheduleTourMocks(page: Page, state: RescheduleTourState) {
  await seedSupabaseAuthSession(page, 'guest');
  await installGuestFormMocks(page, { allowPets: true, allowParking: true });

  await page.route('**/functions/v1/get-guest-trip**', async (route) => {
    await fulfillJson(route, { success: true, data: guestTripPayload(state) });
  });

  await page.route('**/functions/v1/guest-date-change-quote**', async (route) => {
    const url = new URL(route.request().url());
    const toCheckIn = url.searchParams.get('checkIn') ?? '2027-02-10';
    const toCheckOut = url.searchParams.get('checkOut') ?? '2027-02-12';
    await fulfillJson(route, {
      success: true,
      data: { quote: quoteForNewDates(state, toCheckIn, toCheckOut) },
    });
  });

  await page.route('**/functions/v1/guest-date-change-request**', async (route) => {
    if (route.request().method() !== 'POST') {
      await fulfillJson(route, {}, 405);
      return;
    }
    const body = route.request().postDataJSON() as Record<string, unknown>;
    if (body.action === 'withdraw') {
      state.request = null;
      await fulfillJson(route, { success: true, data: { withdrawn: true } });
      return;
    }
    if (body.acknowledged !== true) {
      await fulfillJson(
        route,
        { success: false, error: 'Confirm the reschedule terms first.' },
        400
      );
      return;
    }
    const checkIn = String(body.checkIn ?? '');
    const checkOut = String(body.checkOut ?? '');
    const id = `tour-request-${state.nextRequestSeq++}`;
    state.request = {
      id,
      status: 'open',
      fromCheckIn: TOUR_FROM_CHECK_IN,
      fromCheckOut: TOUR_FROM_CHECK_OUT,
      toCheckIn: checkIn,
      toCheckOut: checkOut,
      guestNote: typeof body.guestNote === 'string' && body.guestNote ? body.guestNote : null,
      hostMessage: null,
      requestedAt: new Date().toISOString(),
      approvedTotalPhp: null,
      approvedFeePhp: null,
      quote: quoteForNewDates(state, checkIn, checkOut),
      guestAcknowledgedAt: new Date().toISOString(),
    };
    await fulfillJson(route, { success: true, data: { request: { id } } });
  });
}

/**
 * Host-side mocks for the reschedule tour: booking detail, the open request row, and
 * approve/decline. Call once per host `page`, before any `page.goto`.
 */
export async function installHostRescheduleTourMocks(page: Page, state: RescheduleTourState) {
  const parkingState = createParkingFlowState();
  const propertyState = createPropertyBookingParkingState({ linked: false });
  await installPropertyBookingParkingMocks(page, parkingState, propertyState, {
    bookingOverrides: {
      status: 'READY_FOR_CHECKIN',
      primary_guest_name: TOUR_GUEST_NAME,
      check_in_date: '12-10-2026',
      check_out_date: '12-12-2026',
      booking_rate: 12000,
      guest_date_change_count: state.options.changesUsed,
      cancellation_policy_snapshot: {
        policy: {
          version: 2,
          presetId: 'moderate',
          tiers: [{ daysBefore: 3, refundPercent: 100 }],
          fallbackRefundPercent: 0,
          remedy: 'reschedule',
          rescheduleWindowDays: state.options.windowDays,
          ...(state.options.rescheduleFeePhp > 0
            ? { rescheduleFeePhp: state.options.rescheduleFeePhp }
            : {}),
        },
        capturedAt: '2026-11-01T00:00:00.000Z',
        capturedFrom: 'guest_form',
        propertyPolicyVersionId: 'policy-v2',
        rendered: {
          title: 'Reschedulable',
          description: 'No refunds. Free to reschedule until 3 days before check-in.',
          shortLabel: 'Reschedulable',
        },
        hash: 'e2e-reschedule-tour-policy',
      },
    },
  });

  await page.route('**/rest/v1/booking_change_requests*', async (route) => {
    const req = state.request;
    if (!req) {
      await fulfillJson(route, []);
      return;
    }
    await fulfillJson(route, [
      {
        id: req.id,
        booking_id: PROPERTY_BOOKING_ID,
        property_id: PROPERTY_ID,
        kind: 'date_change',
        status: req.status,
        from_check_in: req.fromCheckIn,
        from_check_out: req.fromCheckOut,
        to_check_in: req.toCheckIn,
        to_check_out: req.toCheckOut,
        quote: { ...req.quote, guestAcknowledgedAt: req.guestAcknowledgedAt },
        approved_total_php: req.approvedTotalPhp,
        approved_fee_php: req.approvedFeePhp,
        guest_note: req.guestNote,
        host_message: req.hostMessage,
        requested_at: req.requestedAt,
        resolved_at: req.status === 'open' ? null : new Date().toISOString(),
      },
    ]);
  });

  await page.route('**/functions/v1/respond-date-change-request**', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    const req = state.request;
    if (!req) {
      await fulfillJson(route, { success: false, error: 'No open request.' }, 404);
      return;
    }
    if (body.action === 'decline') {
      req.status = 'declined';
      req.hostMessage = typeof body.hostMessage === 'string' ? body.hostMessage : null;
      await fulfillJson(route, {
        success: true,
        data: { declined: true, booking: { id: PROPERTY_BOOKING_ID, status: 'READY_FOR_CHECKIN' } },
      });
      return;
    }
    req.status = 'approved';
    req.approvedTotalPhp = Number(body.approvedTotalPhp ?? req.quote.newTotalPhp ?? 0);
    req.approvedFeePhp = Number(req.quote.feePhp ?? 0);
    state.options.changesUsed += 1;
    await fulfillJson(route, {
      success: true,
      data: { approved: true, booking: { id: PROPERTY_BOOKING_ID, status: 'PENDING_REVIEW' } },
    });
  });
}

export { tourPaths as rescheduleTourPaths };
