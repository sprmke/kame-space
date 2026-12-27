/**
 * Date change quote — pure, deterministic, shared.
 *
 * Answers one question for a Date change policy: if the guest moves this stay to
 * those dates, what happens to the money already paid? Availability and the new
 * stay price are inputs; nothing here reads the database or the live policy, so
 * the host and the guest always see the same numbers.
 *
 * Money basis matches `cancellationRefund.ts`: the percentage applies to what the
 * guest actually paid for the stay, never to the full booking value. A partial
 * tier is a change fee (M1). A cheaper new total never refunds the difference
 * (M2).
 *
 * Mirror: ui/src/features/guest/trip/lib/dateChangeQuote.ts
 * Plan:   docs/workflow/for-testing/reschedulable-cancellation-policy.md §7.3
 */

import {
  normalizeCancellationPolicy,
  normalizeRescheduleFeePhp,
  normalizeRescheduleWindowDays,
  stableStringify,
  type CancellationPolicy,
} from './cancellationPolicy.ts';
import {
  buildCancellationDeadlines,
  computeGuestPaidAmounts,
  manilaCheckInInstant,
  manilaYmdFromDate,
  type CancellationDeadline,
} from './cancellationRefund.ts';

/** Statuses a stay can still be moved in. Mirrors `RESCHEDULABLE_STATUSES`. */
export const DATE_CHANGE_ALLOWED_STATUSES: ReadonlySet<string> = new Set([
  'PENDING_REVIEW',
  'PENDING_DOCUMENTS',
  'PENDING_GAF',
  'PENDING_PARKING_REQUEST',
  'PENDING_PET_REQUEST',
  'READY_FOR_CHECKIN',
]);

export type DateChangeBlockReason =
  | 'unset_policy'
  | 'policy_not_date_change'
  | 'external'
  | 'status'
  | 'change_used'
  | 'after_last_deadline'
  | 'same_dates'
  | 'in_past'
  | 'outside_window'
  | 'invalid_dates';

export type DateChangeAppliedRule = {
  kind: 'tier' | 'fallback' | 'none';
  label: string;
  deadlineIso?: string;
};

export type DateChangeQuoteInput = {
  policy: CancellationPolicy | null;
  booking: {
    bookingRate: number | null;
    downPayment: number | null;
    guestBalancePaid: number | null;
    securityDeposit: number | null;
    /** `YYYY-MM-DD` (legacy `MM-DD-YYYY` accepted). */
    checkInDate: string;
    checkOutDate: string;
    status: string;
    externalSource: string | null;
    guestDateChangeCount: number;
    /** Pet, additional and parking fees are never carried to the new dates. */
    petFee?: number | null;
    hasPets?: boolean;
    additionalFee?: number | null;
    /** Parking paid inside the down payment. It is not carried either. */
    parkingFeeInDownPayment?: number | null;
    /** Applied next-stay voucher: percent off, or legacy fixed peso discount. */
    voucherPercent?: number | null;
    voucherDiscountPhp?: number | null;
  };
  /** Property check-in time `HH:MM`, default `14:00`. */
  checkInTime: string;
  /** When the request is judged. Defaults to now. */
  evaluatedAt?: string | null;
  /** Keep the tier the guest acknowledged instead of re-reading deadlines. */
  carryPercentOverride?: number | null;
  maxChanges?: number;
  newCheckInDate: string;
  newCheckOutDate: string;
  /** Server-priced stay total for the new dates, or the current total when unknown. */
  newStayTotalPhp: number | null;
};

export type DateChangeQuote = {
  allowed: boolean;
  blockReason: DateChangeBlockReason | null;
  remedy: 'refund' | 'reschedule';
  changesUsed: number;
  maxChanges: number;
  /** Percent of what was paid that moves to the new stay. */
  carryPercent: number;
  appliedRule: DateChangeAppliedRule | null;
  deadlines: CancellationDeadline[];
  /** New check-in must be on or before this date. */
  windowEndYmd: string | null;
  windowDays: number | null;
  /** What the guest paid toward the stay itself (pet and additional fees excluded). */
  paidForStayPhp: number;
  /** Pet and additional fees already paid. They do not move; the guest pays them again. */
  feesNotCarriedPhp: number;
  /** Parking paid inside the down payment. It does not move; the parking step re-opens. */
  parkingNotCarriedPhp: number;
  securityDepositPhp: number;
  carriedPhp: number;
  /** Flat reschedule fee set by the host. Included in `feePhp`. */
  flatFeePhp: number;
  /** Everything the guest pays to reschedule: percent fee plus flat fee. */
  feePhp: number;
  currentTotalPhp: number | null;
  /** New stay total before the applied voucher discount. */
  newTotalPhp: number | null;
  /** Voucher discount recomputed on the new stay total. */
  voucherDiscountPhp: number;
  /** New stay total after the voucher discount. Balance and retention use this. */
  voucherAdjustedTotalPhp: number | null;
  newBalancePhp: number;
  /** Paid more than the voucher-adjusted new total; the difference is not refunded (M2). */
  notRefundedPhp: number;
  nightsBefore: number;
  nightsAfter: number;
  warnings: string[];
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole peso, half up. Matches the refund calculator. */
function roundPeso(cents: number): number {
  return Math.round(cents / 100);
}

/** Voucher discount recomputed on a new stay total, matching `stayDateChange`. */
export function voucherDiscountForTotal(
  voucher: { voucherPercent?: number | null; voucherDiscountPhp?: number | null },
  grossTotalPhp: number | null
): number | null {
  if (grossTotalPhp == null) return null;
  const percent = Number(voucher.voucherPercent);
  if (Number.isFinite(percent) && percent > 0) {
    return Math.round((grossTotalPhp * percent) / 100);
  }
  const fixed = Number(voucher.voucherDiscountPhp);
  if (Number.isFinite(fixed) && fixed > 0) {
    return Math.min(fixed, Math.round(grossTotalPhp));
  }
  return null;
}

/** `YYYY-MM-DD` or legacy `MM-DD-YYYY` to a UTC midnight Date. */
export function parseStayYmd(value: string | null | undefined): Date | null {
  const trimmed = String(value ?? '').trim();
  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  let parts: { year: number; month: number; day: number } | null = match
    ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) }
    : null;
  if (!parts) {
    match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(trimmed);
    parts = match
      ? { year: Number(match[3]), month: Number(match[1]), day: Number(match[2]) }
      : null;
  }
  if (!parts) return null;
  const date = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  // Reject rolled dates such as 2027-02-31, which Date.UTC silently turns into March 3.
  if (
    date.getUTCFullYear() !== parts.year ||
    date.getUTCMonth() !== parts.month - 1 ||
    date.getUTCDate() !== parts.day
  ) {
    return null;
  }
  return date;
}

function toYmdUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Nights between two dates. A same-day stay occupies one night. */
export function countStayNightsFromYmd(
  checkIn: Date | null,
  checkOut: Date | null
): number {
  if (!checkIn || !checkOut) return 0;
  if (checkIn.getTime() === checkOut.getTime()) return 1;
  const nights = Math.round((checkOut.getTime() - checkIn.getTime()) / DAY_MS);
  return nights > 0 ? nights : 0;
}

export function computeDateChangeQuote(input: DateChangeQuoteInput): DateChangeQuote {
  const policy =
    input.policy === null ? null : normalizeCancellationPolicy(input.policy);
  const remedy: 'refund' | 'reschedule' =
    policy?.remedy === 'reschedule' ? 'reschedule' : 'refund';
  const maxChanges = input.maxChanges ?? 1;
  const changesUsed = Math.max(0, Number(input.booking.guestDateChangeCount) || 0);

  const paid = computeGuestPaidAmounts({
    downPayment: input.booking.downPayment,
    guestBalancePaid: input.booking.guestBalancePaid,
    securityDeposit: input.booking.securityDeposit,
  });

  // Pet and additional fees are paid inside the balance, but they belong to the old
  // stay: only the stay payment carries over, the rest is paid again.
  const petFeeDue = input.booking.hasPets ? Math.max(0, Number(input.booking.petFee) || 0) : 0;
  const extraFeesDue = petFeeDue + Math.max(0, Number(input.booking.additionalFee) || 0);
  // The security deposit is already out of `paidForStayPhp`, so it cannot cover a fee.
  const feesNotCarriedPhp = Math.min(
    extraFeesDue,
    Math.max(0, (Number(input.booking.guestBalancePaid) || 0) - paid.securityDepositPhp),
    paid.paidForStayPhp
  );
  const parkingNotCarriedPhp = Math.min(
    Math.max(0, Number(input.booking.parkingFeeInDownPayment) || 0),
    Math.max(0, Number(input.booking.downPayment) || 0),
    Math.max(0, paid.paidForStayPhp - feesNotCarriedPhp)
  );
  const stayPaidPhp = Math.max(0, paid.paidForStayPhp - feesNotCarriedPhp - parkingNotCarriedPhp);

  const windowDays =
    remedy === 'reschedule' ? normalizeRescheduleWindowDays(policy?.rescheduleWindowDays) : null;
  const currentCheckIn = parseStayYmd(input.booking.checkInDate);
  const windowEndYmd =
    currentCheckIn && windowDays
      ? toYmdUtc(new Date(currentCheckIn.getTime() + windowDays * DAY_MS))
      : null;

  const newCheckIn = parseStayYmd(input.newCheckInDate);
  const newCheckOut = parseStayYmd(input.newCheckOutDate);
  const newCheckInYmd = newCheckIn ? toYmdUtc(newCheckIn) : '';
  const newCheckOutYmd = newCheckOut ? toYmdUtc(newCheckOut) : '';
  const normalizedCurrentCheckInYmd = currentCheckIn ? toYmdUtc(currentCheckIn) : '';
  const normalizedCurrentCheckOutYmd = parseStayYmd(input.booking.checkOutDate)
    ? toYmdUtc(parseStayYmd(input.booking.checkOutDate)!)
    : '';
  const nightsBefore = countStayNightsFromYmd(currentCheckIn, parseStayYmd(input.booking.checkOutDate));
  const nightsAfter = countStayNightsFromYmd(newCheckIn, newCheckOut);

  const evaluatedAt = input.evaluatedAt ? new Date(input.evaluatedAt) : new Date();
  const judgedMs = Number.isNaN(evaluatedAt.getTime()) ? Date.now() : evaluatedAt.getTime();
  const todayYmd = manilaYmdFromDate(new Date(judgedMs));

  const checkInInstant = currentCheckIn
    ? manilaCheckInInstant(input.booking.checkInDate, input.checkInTime)
    : null;
  const deadlines = policy && checkInInstant ? buildCancellationDeadlines(policy, checkInInstant) : [];

  const newTotalPhp = input.newStayTotalPhp ?? input.booking.bookingRate;
  const voucherDiscountPhp =
    input.newStayTotalPhp == null
      ? 0
      : Math.max(0, voucherDiscountForTotal(input.booking, input.newStayTotalPhp) ?? 0);
  const voucherAdjustedTotalPhp =
    newTotalPhp == null ? null : Math.max(0, Math.round(newTotalPhp) - voucherDiscountPhp);

  const base = {
    remedy,
    changesUsed,
    maxChanges,
    deadlines,
    windowEndYmd,
    windowDays,
    paidForStayPhp: stayPaidPhp,
    feesNotCarriedPhp,
    parkingNotCarriedPhp,
    securityDepositPhp: paid.securityDepositPhp,
    currentTotalPhp: input.booking.bookingRate,
    newTotalPhp,
    voucherDiscountPhp,
    voucherAdjustedTotalPhp,
    nightsBefore,
    nightsAfter,
    warnings: [] as string[],
  };

  const blocked = (
    blockReason: DateChangeBlockReason,
    label: string
  ): DateChangeQuote => ({
    ...base,
    allowed: false,
    blockReason,
    carryPercent: 0,
    appliedRule: { kind: 'none', label },
    carriedPhp: 0,
    flatFeePhp: 0,
    feePhp: 0,
    newBalancePhp: 0,
    notRefundedPhp: 0,
  });

  if (!policy) return blocked('unset_policy', 'No cancellation policy on file');
  if (policy.needsReview) return blocked('unset_policy', 'The host is still setting up the policy');
  if (input.booking.externalSource?.trim()) {
    return blocked('external', 'Reschedule on the channel where you booked');
  }
  if (remedy !== 'reschedule') {
    return blocked('policy_not_date_change', 'This booking has a refund policy, not a reschedule policy');
  }
  if (!DATE_CHANGE_ALLOWED_STATUSES.has(String(input.booking.status ?? '').trim())) {
    return blocked('status', 'This booking can no longer be changed');
  }
  if (changesUsed >= maxChanges) {
    return blocked('change_used', 'You have already rescheduled this booking');
  }
  if (!newCheckIn || !newCheckOut) {
    return blocked('invalid_dates', 'Choose new dates');
  }
  if (!currentCheckIn || !checkInInstant) {
    return blocked('invalid_dates', 'The current dates on this booking are not valid');
  }
  if (judgedMs >= checkInInstant.getTime()) {
    return blocked('after_last_deadline', 'Your stay has already started');
  }
  if (newCheckOut.getTime() < newCheckIn.getTime()) {
    return blocked('invalid_dates', 'Check-out cannot be before check-in');
  }
  if (
    newCheckInYmd === normalizedCurrentCheckInYmd &&
    newCheckOutYmd === normalizedCurrentCheckOutYmd
  ) {
    return blocked('same_dates', 'Choose different dates');
  }
  if (newCheckInYmd < todayYmd) {
    return blocked('in_past', 'Choose a future check-in date');
  }
  if (windowEndYmd && newCheckInYmd > windowEndYmd) {
    return blocked('outside_window', 'The new check-in is too far from the original date');
  }

  const matched = deadlines.find(
    (deadline) => judgedMs <= new Date(deadline.deadlineIso).getTime()
  );
  const overrideRaw = input.carryPercentOverride;
  const overrideCarry =
    overrideRaw != null &&
    Number.isFinite(Number(overrideRaw)) &&
    Number(overrideRaw) > 0 &&
    Number(overrideRaw) <= 100
      ? Math.round(Number(overrideRaw))
      : null;
  const carryPercent =
    overrideCarry ?? (matched ? matched.refundPercent : policy.fallbackRefundPercent);
  if (carryPercent <= 0) {
    return blocked('after_last_deadline', 'Rescheduling is not allowed at this time');
  }

  const paidCents = Math.round(stayPaidPhp * 100);
  const carriedCents = Math.round((paidCents * carryPercent) / 100);
  const carriedPhp = roundPeso(carriedCents);
  const flatFeePhp = normalizeRescheduleFeePhp(policy.rescheduleFeePhp);
  const feePhp = Math.max(0, stayPaidPhp - carriedPhp) + flatFeePhp;

  // Pet and additional fees paid before are charged again, and the flat fee is new money.
  const newBalancePhp =
    voucherAdjustedTotalPhp == null
      ? 0
      : Math.max(0, voucherAdjustedTotalPhp - carriedPhp) + feesNotCarriedPhp + flatFeePhp;
  const notRefundedPhp =
    voucherAdjustedTotalPhp == null
      ? 0
      : Math.max(0, stayPaidPhp - voucherAdjustedTotalPhp);

  const warnings: string[] = [];
  if (notRefundedPhp > 0) {
    warnings.push('What you paid above the new total is not refunded.');
  }
  if (newTotalPhp == null) {
    warnings.push('The new stay total is an estimate until your host confirms it.');
  }

  return {
    ...base,
    allowed: true,
    blockReason: null,
    carryPercent,
    appliedRule:
      matched && matched.refundPercent === carryPercent
        ? {
            kind: 'tier',
            label:
              carryPercent >= 100
                ? flatFeePhp > 0
                  ? 'Reschedule fee'
                  : 'Free reschedule'
                : `${100 - carryPercent}% reschedule fee`,
            deadlineIso: matched.deadlineIso,
          }
        : { kind: 'fallback', label: `${100 - carryPercent}% reschedule fee` },
    carriedPhp,
    flatFeePhp,
    feePhp,
    newBalancePhp,
    notRefundedPhp,
    warnings,
  };
}

/**
 * Stable identity for the material terms a guest reviews. Stored alongside the
 * quote and checked when the guest sends the request, so an acknowledgment can
 * never attach to a quote with different numbers.
 */
export function dateChangeQuoteFingerprint(
  quote: DateChangeQuote,
  newCheckInDate = '',
  newCheckOutDate = ''
): string {
  const material = {
    newCheckInDate,
    newCheckOutDate,
    allowed: quote.allowed,
    blockReason: quote.blockReason,
    carryPercent: quote.carryPercent,
    carriedPhp: quote.carriedPhp,
    paidForStayPhp: quote.paidForStayPhp,
    feesNotCarriedPhp: quote.feesNotCarriedPhp,
    parkingNotCarriedPhp: quote.parkingNotCarriedPhp,
    securityDepositPhp: quote.securityDepositPhp,
    flatFeePhp: quote.flatFeePhp,
    feePhp: quote.feePhp,
    currentTotalPhp: quote.currentTotalPhp,
    newTotalPhp: quote.newTotalPhp,
    voucherDiscountPhp: quote.voucherDiscountPhp,
    voucherAdjustedTotalPhp: quote.voucherAdjustedTotalPhp,
    newBalancePhp: quote.newBalancePhp,
    notRefundedPhp: quote.notRefundedPhp,
    windowEndYmd: quote.windowEndYmd,
    deadlines: quote.deadlines,
    appliedRule: quote.appliedRule,
  };
  const input = stableStringify(material);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= BigInt(input.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  return hash.toString(16).padStart(16, '0');
}

export type DateChangeApprovalReconciliation = {
  /** Reschedule fee stored on the booking and on the resolved request. */
  approvedFeePhp: number;
  /** Pet, additional and bundled parking fees charged again. */
  paidAgainPhp: number;
  newBalancePhp: number;
  /** Voucher discount recomputed on the approved total. */
  voucherDiscountPhp: number;
  /** Received-payment credit applied to the new charges. */
  appliedCreditPhp: number;
  /** Old credit above the voucher-adjusted new total; not refunded or credited. */
  retainedExcessPhp: number;
  /** Recorded received payments stay unchanged. */
  downPaymentPhp: number | null;
  guestBalancePaidPhp: number | null;
};

/**
 * Reconciles the stored fee and payment credit with the quote at approval time.
 *
 * When the old stay payment is more than the voucher-adjusted new total, the
 * excess is not refunded and cannot absorb the flat fee. Store that excess as
 * retained and cap the applied credit separately, keeping received payments as
 * the cash records and keeping the balance equal to `quote.newBalancePhp`.
 */
export function reconcileDateChangeApproval(input: {
  quote: DateChangeQuote;
  approvedTotalPhp: number;
  downPayment?: number | null;
  guestBalancePaid?: number | null;
  /** Discount for the approved total; defaults to the quoted total's discount. */
  voucherDiscountPhp?: number | null;
}): DateChangeApprovalReconciliation {
  const quote = input.quote;
  const approvedTotal = Math.max(0, Math.round(input.approvedTotalPhp));
  const voucherDiscountPhp = Math.max(
    0,
    Math.round(input.voucherDiscountPhp ?? quote.voucherDiscountPhp ?? 0)
  );
  const adjustedApprovedTotal = Math.max(0, approvedTotal - voucherDiscountPhp);
  const paidAgainPhp =
    Math.max(0, quote.feesNotCarriedPhp) + Math.max(0, quote.parkingNotCarriedPhp);
  const approvedFeePhp = Math.max(0, quote.feePhp) + paidAgainPhp;
  const excess = Math.max(0, Math.round(quote.carriedPhp) - adjustedApprovedTotal);

  const originalDown =
    input.downPayment == null || !Number.isFinite(Number(input.downPayment))
      ? null
      : Math.max(0, Number(input.downPayment));
  const originalBalance =
    input.guestBalancePaid == null || !Number.isFinite(Number(input.guestBalancePaid))
      ? null
      : Math.max(0, Number(input.guestBalancePaid));
  const totalReceived = Math.max(0, (originalDown ?? 0) + (originalBalance ?? 0));
  const retainedExcessPhp = Math.min(excess, totalReceived);
  const appliedCreditPhp = Math.max(0, totalReceived - retainedExcessPhp);

  return {
    approvedFeePhp,
    paidAgainPhp,
    newBalancePhp: Math.max(0, Math.round(quote.newBalancePhp)),
    voucherDiscountPhp,
    appliedCreditPhp,
    retainedExcessPhp,
    downPaymentPhp: originalDown,
    guestBalancePaidPhp: originalBalance,
  };
}

/** Map a `guest_submissions` row to the quote's money and stay input. */
export function dateChangeBookingInputFromRow(row: Record<string, unknown>): {
  bookingRate: number | null;
  downPayment: number | null;
  guestBalancePaid: number | null;
  securityDeposit: number | null;
  checkInDate: string;
  checkOutDate: string;
  status: string;
  externalSource: string | null;
  guestDateChangeCount: number;
  petFee: number | null;
  hasPets: boolean;
  additionalFee: number | null;
  parkingFeeInDownPayment: number | null;
  voucherPercent: number | null;
  voucherDiscountPhp: number | null;
} {
  const num = (value: unknown): number | null => {
    if (value === null || value === undefined || value === '') return null;
    const n = Number(value);
    return Number.isFinite(n) ? n : null;
  };
  return {
    bookingRate: num(row.booking_rate),
    downPayment: num(row.down_payment),
    guestBalancePaid: num(row.guest_balance_paid_amount),
    securityDeposit: num(row.security_deposit),
    checkInDate: typeof row.check_in_date === 'string' ? row.check_in_date : '',
    checkOutDate: typeof row.check_out_date === 'string' ? row.check_out_date : '',
    status: typeof row.status === 'string' ? row.status : '',
    externalSource: typeof row.external_source === 'string' ? row.external_source : null,
    guestDateChangeCount: Math.max(0, Number(row.guest_date_change_count) || 0),
    petFee: num(row.pet_fee),
    hasPets: row.has_pets === true || row.has_pets === 'true',
    additionalFee: num(row.guest_additional_fee),
    parkingFeeInDownPayment:
      (row.need_parking === true || row.need_parking === 'true') &&
      (row.parking_fee_included_in_downpayment === true ||
        row.parking_fee_included_in_downpayment === 'true')
        ? num(row.parking_rate_guest)
        : null,
    voucherPercent: num(row.applied_voucher_percent),
    voucherDiscountPhp: num(row.applied_voucher_discount_php),
  };
}
