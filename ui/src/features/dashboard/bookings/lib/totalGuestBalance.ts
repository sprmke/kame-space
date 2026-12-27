import type { BookingFinanceInput } from '@/features/dashboard/bookings/lib/bookingFinance';

function toMoneyNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'string' ? Number(value) : value;
  return Number.isNaN(n) ? 0 : n;
}

function bookingFlagTrue(value: boolean | string | null | undefined): boolean {
  return value === true || value === 'true';
}

/** Pet fee counts toward guest balance only when the guest is bringing pets. */

import { isOtaPrepaidSource } from '@/lib/bookingChannel';

function petFeeForGuestBalance(booking: BookingFinanceInput): number {
  return bookingFlagTrue(booking.has_pets) ? toMoneyNumber(booking.pet_fee) : 0;
}

/**
 * Parking is settled separately via the Parking Request form (downpayment
 * bundle or separate parking payment receipt) — never included here.
 */
function parkingFeeForGuestBalance(_booking: BookingFinanceInput): number {
  return 0;
}

function petAndAdditionalFeesForGuestBalance(booking: BookingFinanceInput): number {
  return (
    petFeeForGuestBalance(booking) +
    parkingFeeForGuestBalance(booking) +
    toMoneyNumber(booking.guest_additional_fee) +
    // A partial date change tier is a real fee, never a refund.
    toMoneyNumber(booking.date_change_fee_php)
  );
}

/**
 * Total amount due from the guest before check-in (matches `ReviewPricingForm`
 * live total and `PricingSummaryCard` on the booking detail page).
 *
 * **OTA prepaid (Airbnb, Agoda, Booking.com):** stay rate, down payment, and
 * security deposit are excluded — the guest pays the channel. Only pet fee and
 * additional guest fees count.
 *
 * Excludes parking — pay parking is recorded and verified on the Parking Request
 * sub-step. `guest_submissions.balance` is the recorded “balance” line item only.
 */
/** Payment receipt is required only when the guest owes a positive balance. */
export function guestBalancePaymentReceiptRequired(totalDue: number): boolean {
  return Math.round(totalDue * 100) !== 0;
}

export function computeTotalGuestBalance(booking: BookingFinanceInput): number | null {
  if (booking.booking_rate == null || booking.booking_rate === '') return null;

  const petAndAdditional = petAndAdditionalFeesForGuestBalance(booking);
  if (isOtaPrepaidSource(booking.booking_source)) {
    return petAndAdditional;
  }

  const rate = toMoneyNumber(booking.booking_rate);
  return (
    rate -
    toMoneyNumber(booking.down_payment) +
    toMoneyNumber(booking.security_deposit) +
    petAndAdditional +
    // Retained excess keeps the credit cap correct while received payments stay intact.
    toMoneyNumber(booking.date_change_retained_excess_php)
  );
}

/** Amount recorded toward **total guest balance** (RFCI → SD details settlement). */
export function guestBalancePaidRecorded(booking: BookingFinanceInput): number {
  const raw = booking.guest_balance_paid_amount;
  if (raw === null || raw === undefined || raw === '') return 0;
  const n = typeof raw === 'string' ? Number(raw) : raw;
  if (Number.isNaN(n) || n < 0) return 0;
  return Math.round(n * 100) / 100;
}
