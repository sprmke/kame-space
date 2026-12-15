import { guestEdgeAuthHeaders } from '@/features/guest/auth/lib/guestEdgeAuthHeaders';
import {
  readGuestBookingAccessToken,
  storeGuestBookingAccessToken,
} from '@/features/guest/form/lib/guestBookingAccess';

const FUNCTIONS_URL = (import.meta.env.VITE_SUPABASE_URL as string).replace(/\/$/, '');

export type GuestTripDocument = {
  id: string;
  label: string;
  kind: 'gaf' | 'pet' | 'parking' | 'other';
  status: 'ready' | 'pending';
  /** Relative app path (`/properties/…/document?…`) or absolute file URL. */
  href: string | null;
};

/** Mirrors `GuestTripDetailDto` in `supabase/functions/_shared/guestTrip.ts`. */
export type GuestTrip = {
  bookingId: string;
  status: string;
  statusUpdatedAt: string | null;
  createdAt: string | null;
  bookingSource: string | null;
  property: { id: string; slug: string; name: string; imageUrl: string | null };
  stay: {
    checkInDate: string;
    checkOutDate: string;
    checkInTime: string | null;
    checkOutTime: string | null;
    nights: number;
    adults: number;
    children: number;
    guestNames: string[];
    email: string;
    phone: string;
    specialRequests: string | null;
  };
  pet: { name: string; type: string | null } | null;
  parking: {
    requested: boolean;
    carPlate: string | null;
    linkedBookingId: string | null;
    linkedStatus: string | null;
    findPath: string | null;
  };
  payment: {
    /** False while pending review: the host sets rates during review. */
    ratesConfirmed: boolean;
    bookingRate: number | null;
    downPayment: number | null;
    securityDeposit: number | null;
    petFee: number | null;
    additionalFee: number | null;
    /** Total guest balance (stay balance + deposit + fees), same as emails. */
    totalBalance: number | null;
    /** Balance payments the host has recorded. */
    balancePaid: number;
    /** Still unpaid, never below 0. */
    amountDue: number | null;
    isOtaPrepaid: boolean;
  };
  refund: { amount: number | null; settledAt: string | null };
  cancellation: {
    /** Why it was cancelled; `request_expired` when the expiry cron did it. */
    reasonCode: string | null;
    policy: {
      title: string;
      description: string;
      shortLabel: string;
      timeline: Array<{ daysBefore: number; refundPercent: number; label: string }>;
      fallbackRefundPercent: number;
      remedy?: 'refund' | 'reschedule';
      windowDays?: number | null;
      rescheduleFeePhp?: number;
      needsReview: boolean;
      unset: boolean;
      capturedFrom: string | null;
    };
    nonRefundable: boolean;
    outcome: {
      mode: 'computed' | 'host_decides' | 'external' | 'after_checkin' | 'not_cancellable';
      refundPercent: number | null;
      checkInInstantIso: string;
      cancellableUntilIso: string;
      deadlines: Array<{
        daysBefore: number;
        refundPercent: number;
        deadlineIso: string;
        label: string;
      }>;
      nextDeadline: {
        daysBefore: number;
        refundPercent: number;
        deadlineIso: string;
        label: string;
      } | null;
      amountPaidPhp: number;
      refundablePaidPhp: number;
      retainedPhp: number;
      refundDuePhp: number;
      appliedRule: { kind: string; label: string; deadlineIso?: string } | null;
      warnings: string[];
      lines: Array<{
        kind: string;
        label: string;
        amountPhp: number;
        note?: string;
      }>;
    };
    canCancel: boolean;
    canRequest: boolean;
    canWithdraw: boolean;
    request: {
      id: string;
      status: string;
      reasonCode: string;
      requestedAt: string;
      hostMessage: string | null;
    } | null;
    refund: {
      amountPhp: number;
      status: 'not_due' | 'awaiting_guest_details' | 'pending' | 'sent' | 'cancelled';
      sentAt: string | null;
      method: string | null;
      proofUrl: string | null;
    } | null;
  };
  /** Date change state for a Date change policy. Absent on older cached payloads. */
  dateChange?: {
    enabled: boolean;
    windowEndYmd: string | null;
    windowDays: number | null;
    /** Flat reschedule fee set by the host, in pesos. */
    rescheduleFeePhp?: number;
    changesUsed: number;
    maxChanges: number;
    deadlines: Array<{ daysBefore: number; refundPercent: number; deadlineIso: string }>;
    allowed: boolean;
    blockReason: string | null;
    request: {
      id: string;
      status: string;
      fromCheckIn: string;
      fromCheckOut: string;
      toCheckIn: string;
      toCheckOut: string;
      guestNote: string | null;
      hostMessage: string | null;
      requestedAt: string;
      approvedTotalPhp: number | null;
      approvedFeePhp: number | null;
    } | null;
  };
  documents: GuestTripDocument[];
  actions: {
    canEditBooking: boolean;
    sdFormAvailable: boolean;
    reviewAvailable: boolean;
    reviewSubmitted: boolean;
    helpAvailable: boolean;
  };
  review: {
    state: 'open' | 'submitted' | 'published' | 'closed' | 'unavailable';
    closesAt: string | null;
    hostReviewed: boolean;
    guestRating?: number | null;
    guestText?: string | null;
    hostRating?: number | null;
    hostText?: string | null;
  };
  stayGuidePath: string | null;
  /**
   * Structured arrival essentials. Secrets are null until `revealAt` passes. Optional so a
   * payload cached before this shipped still renders.
   */
  essentials?: GuestTripEssentials | null;
  /** Host check-in / check-out steps, rendered for this booking. */
  instructions?: { checkInHtml: string | null; checkOutHtml: string | null };
  /** Guest-visible custom templates for this trip stage. */
  hostSections?: Array<{ id: string; name: string; html: string; phase: string }>;
  voucher: { code: string; amount: number | null; redeemed: boolean } | null;
  contact: {
    name: string;
    phone: string;
    email: string;
    facebookUrl: string;
    airbnbUrl: string;
  };
  accessToken: string | null;
};

export type GuestTripEssentials = {
  wifiName: string | null;
  wifiPassword: string | null;
  doorCode: string | null;
  unitFloor: string | null;
  parkingSlotNote: string | null;
  /** Whether a door code exists at all; its value stays hidden until `revealAt`. */
  hasDoorCode: boolean;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  buildingSecurityPhone: string | null;
  garbageSchedule: string | null;
  quietHours: string | null;
  /** ISO timestamp the secrets become readable, or null when they already are. */
  revealAt: string | null;
  hasAny: boolean;
};

export type GuestTripErrorCode = 'sign_in_required' | 'not_found' | 'unknown';

export class GuestTripError extends Error {
  readonly code: GuestTripErrorCode;
  /** HTTP status when the server answered; absent for a client-side failure. */
  readonly status?: number;

  constructor(code: GuestTripErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'GuestTripError';
    this.code = code;
    this.status = status;
  }
}

export const GUEST_TRIP_QUERY_KEY = ['guest-trip'] as const;

export async function fetchGuestTrip(bookingId: string, propertySlug: string): Promise<GuestTrip> {
  const id = bookingId.trim();
  const params = new URLSearchParams({ bookingId: id });
  if (propertySlug.trim()) params.set('property', propertySlug.trim());
  const access = readGuestBookingAccessToken(id);
  if (access) params.set('access', access);

  const res = await fetch(`${FUNCTIONS_URL}/get-guest-trip?${params.toString()}`, {
    headers: await guestEdgeAuthHeaders(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    message?: string;
    data?: GuestTrip;
  };

  if (!res.ok || !json.success || !json.data) {
    const message = json.message ?? "We couldn't load this booking.";
    // Status lets `reportQueryError` treat a wrong/expired link as an outcome, not a fault.
    if (res.status === 401 || json.error === 'sign_in_required') {
      throw new GuestTripError('sign_in_required', message, res.status);
    }
    if (res.status === 404) throw new GuestTripError('not_found', message, res.status);
    throw new GuestTripError('unknown', message, res.status);
  }

  // Signed-in owners get a token so SD form / review / edit links work in this tab.
  if (json.data.accessToken) storeGuestBookingAccessToken(id, json.data.accessToken);
  return json.data;
}

// ─── Cancellation actions ────────────────────────────────────────────────────

export class GuestCancellationError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'GuestCancellationError';
    this.code = code;
    this.status = status;
  }
}

async function postGuestCancellation<T>(
  functionName: string,
  body: Record<string, unknown>
): Promise<T> {
  const res = await fetch(`${FUNCTIONS_URL}/${functionName}`, {
    method: 'POST',
    headers: { ...(await guestEdgeAuthHeaders()), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    message?: string;
    data?: T;
  };
  if (!res.ok || !json.success) {
    throw new GuestCancellationError(
      json.error ?? 'unknown',
      json.message ?? json.error ?? 'Something went wrong. Try again.',
      res.status
    );
  }
  return json.data as T;
}

export type CancellationActionInput = {
  bookingId: string;
  reasonCode: string;
  reasonNote?: string;
};

export async function cancelGuestBooking(input: CancellationActionInput) {
  return postGuestCancellation<{
    cancelled: boolean;
    outcome: GuestTrip['cancellation']['outcome'];
  }>('guest-cancel-booking', {
    bookingId: input.bookingId,
    accessToken: readGuestBookingAccessToken(input.bookingId) ?? undefined,
    reasonCode: input.reasonCode,
    reasonNote: input.reasonNote ?? '',
    confirm: true,
  });
}

export async function requestGuestCancellation(input: CancellationActionInput) {
  return postGuestCancellation<{ request: { id: string } }>('guest-cancellation-request', {
    bookingId: input.bookingId,
    accessToken: readGuestBookingAccessToken(input.bookingId) ?? undefined,
    action: 'create',
    reasonCode: input.reasonCode,
    reasonNote: input.reasonNote ?? '',
  });
}

export async function withdrawGuestCancellationRequest(bookingId: string) {
  return postGuestCancellation<{ withdrawn: boolean }>('guest-cancellation-request', {
    bookingId,
    accessToken: readGuestBookingAccessToken(bookingId) ?? undefined,
    action: 'withdraw',
  });
}

// ─── Date change actions ─────────────────────────────────────────────────────

export type GuestDateChangeQuote = {
  allowed: boolean;
  blockReason: string | null;
  available: boolean;
  conflictNights: string[];
  /** Fingerprint of the material terms the guest reviewed. */
  fingerprint?: string;
  carryPercent: number;
  carriedPhp: number;
  /** Percent fee plus the host's flat fee. */
  feePhp: number;
  /** The flat part of `feePhp`. */
  flatFeePhp?: number;
  /** Pet and additional fees already paid. They do not move; the guest pays them again. */
  feesNotCarriedPhp?: number;
  /** Parking paid inside the down payment. Added to the balance and paid again. */
  parkingNotCarriedPhp?: number;
  currentTotalPhp: number | null;
  newTotalPhp: number | null;
  /** Voucher discount recomputed on the new stay total. */
  voucherDiscountPhp?: number;
  /** New stay total after the voucher discount. */
  voucherAdjustedTotalPhp?: number | null;
  newBalancePhp: number;
  notRefundedPhp: number;
  nightsBefore: number;
  nightsAfter: number;
  windowEndYmd: string | null;
  warnings: string[];
};

export async function fetchGuestDateChangeQuote(
  bookingId: string,
  checkIn: string,
  checkOut: string
): Promise<GuestDateChangeQuote> {
  const id = bookingId.trim();
  const params = new URLSearchParams({ bookingId: id, checkIn, checkOut });
  const access = readGuestBookingAccessToken(id);
  if (access) params.set('access', access);
  const res = await fetch(`${FUNCTIONS_URL}/guest-date-change-quote?${params.toString()}`, {
    headers: await guestEdgeAuthHeaders(),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    message?: string;
    data?: { quote: GuestDateChangeQuote };
  };
  if (!res.ok || !json.success || !json.data) {
    throw new GuestCancellationError(
      json.error ?? 'unknown',
      json.message ?? 'Could not quote those dates.',
      res.status
    );
  }
  return json.data.quote;
}

export async function requestGuestDateChange(input: {
  bookingId: string;
  checkIn: string;
  checkOut: string;
  guestNote?: string;
  quoteFingerprint?: string;
}) {
  return postGuestCancellation<{ request: { id: string } }>('guest-date-change-request', {
    bookingId: input.bookingId,
    accessToken: readGuestBookingAccessToken(input.bookingId) ?? undefined,
    action: 'create',
    acknowledged: true,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guestNote: input.guestNote ?? '',
    ...(input.quoteFingerprint ? { quoteFingerprint: input.quoteFingerprint } : {}),
  });
}

export async function withdrawGuestDateChangeRequest(bookingId: string) {
  return postGuestCancellation<{ withdrawn: boolean }>('guest-date-change-request', {
    bookingId,
    accessToken: readGuestBookingAccessToken(bookingId) ?? undefined,
    action: 'withdraw',
  });
}

export async function submitGuestRefundDetails(input: {
  bookingId: string;
  method: 'same_phone' | 'other_bank' | 'cash';
  bank?: string;
  accountName?: string;
  accountNumber?: string;
  phone?: string;
}) {
  return postGuestCancellation<{ refund: Record<string, unknown> }>('submit-guest-refund-details', {
    bookingId: input.bookingId,
    accessToken: readGuestBookingAccessToken(input.bookingId) ?? undefined,
    method: input.method,
    bank: input.bank,
    accountName: input.accountName,
    accountNumber: input.accountNumber,
    phone: input.phone,
  });
}

/**
 * Sends a balance payment receipt photo/PDF from the trip page (plan 3.3).
 *
 * Authorized by the booking access token or the signed-in guest, exactly like the trip
 * payload. Writes the same column the host dashboard reads; never changes the status.
 */
export async function uploadGuestTripPaymentReceipt(
  bookingId: string,
  file: File
): Promise<{ url: string; aiVerdict: string | null }> {
  const id = bookingId.trim();
  const form = new FormData();
  form.append('bookingId', id);
  const access = readGuestBookingAccessToken(id);
  if (access) form.append('access', access);
  form.append('assetType', 'guest_balance_payment_receipt');
  form.append('file', file);

  const res = await fetch(`${FUNCTIONS_URL}/guest-trip-payment-receipt`, {
    method: 'POST',
    headers: await guestEdgeAuthHeaders(),
    body: form,
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    data?: { url?: string; aiVerdict?: string | null };
  };
  if (!res.ok || !json.success) {
    throw new Error(json.error ?? 'We could not send your receipt.');
  }
  return { url: String(json.data?.url ?? ''), aiVerdict: json.data?.aiVerdict ?? null };
}

// ─── Urgent help (SAFE-01) ───────────────────────────────────────────────────

export type GuestTripHelpKind = 'cant_get_in' | 'not_as_described' | 'unsafe' | 'other';

/** File a booking-linked urgent help request. Returns whether an open one already exists. */
export async function requestGuestTripHelp(input: {
  bookingId: string;
  kind: GuestTripHelpKind;
  note?: string;
}): Promise<{ alreadyOpen: boolean }> {
  const res = await fetch(`${FUNCTIONS_URL}/guest-trip-help`, {
    method: 'POST',
    headers: {
      ...(await guestEdgeAuthHeaders()),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  });
  const json = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    error?: string;
    message?: string;
    data?: { alreadyOpen?: boolean };
  };
  if (!res.ok || !json.success) {
    throw new Error(json.error ?? json.message ?? 'Could not send the request');
  }
  return { alreadyOpen: Boolean(json.data?.alreadyOpen) };
}
