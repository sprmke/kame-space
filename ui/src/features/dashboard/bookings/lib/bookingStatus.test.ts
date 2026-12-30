import { describe, expect, it } from 'vitest';

import {
  BOOKING_STATUSES,
  bookingRowStatusLabel,
  canCancelBookingAtStatus,
  canGuestPublicUpdateForm,
  isStayGuideEligibleStatus,
  STATUS_LABELS,
  STATUS_TONE,
  statusLabel,
  statusTone,
  TERMINAL_STATUSES,
} from '@/features/dashboard/bookings/lib/bookingStatus';

describe('bookingStatus', () => {
  it('defines label and tone for every status', () => {
    for (const status of BOOKING_STATUSES) {
      expect(STATUS_LABELS[status].length).toBeGreaterThan(0);
      expect(STATUS_TONE[status]).toBeTruthy();
    }
  });

  it.each(['constructor', 'toString', '__proto__', 'SOMETHING_NEW'])(
    'shows unknown status %s as neutral with its own text',
    (status) => {
      expect(statusTone(status)).toBe('neutral');
      expect(statusLabel(status)).toBe(status);
    }
  );

  it('keeps parking-only status tones and labels', () => {
    expect(statusTone('PENDING_HOST_ACCEPTANCE')).toBe('amber');
    expect(statusTone('PENDING_PAYMENT')).toBe('amber');
    expect(statusTone('NO_HOST_AVAILABLE')).toBe('neutral');
    expect(statusLabel('NO_HOST_AVAILABLE')).toBe('No host');
  });

  it('guest form updates only in pending review', () => {
    expect(canGuestPublicUpdateForm('PENDING_REVIEW')).toBe(true);
    expect(canGuestPublicUpdateForm('READY_FOR_CHECKIN')).toBe(false);
  });

  it('stay guide eligible statuses', () => {
    expect(isStayGuideEligibleStatus('READY_FOR_CHECKIN')).toBe(true);
    expect(isStayGuideEligibleStatus('PENDING_REVIEW')).toBe(false);
  });

  it('cancel allowed before check-out stage', () => {
    expect(canCancelBookingAtStatus('READY_FOR_CHECKIN')).toBe(true);
    expect(canCancelBookingAtStatus('READY_FOR_CHECKOUT')).toBe(false);
    expect(canCancelBookingAtStatus('COMPLETED')).toBe(false);
  });

  it('terminal statuses are completed and cancelled', () => {
    expect(TERMINAL_STATUSES.has('COMPLETED')).toBe(true);
    expect(TERMINAL_STATUSES.has('CANCELLED')).toBe(true);
    expect(TERMINAL_STATUSES.has('PENDING_REVIEW')).toBe(false);
  });
});

describe('bookingRowStatusLabel', () => {
  it('reads Checking payment while a parking receipt is under review', () => {
    expect(
      bookingRowStatusLabel({ status: 'PENDING_PAYMENT', parking_payment_under_review: true })
    ).toBe('Checking payment');
  });

  it('falls back to the status label otherwise', () => {
    expect(bookingRowStatusLabel({ status: 'PENDING_PAYMENT' })).toBe('Awaiting payment');
    expect(
      bookingRowStatusLabel({ status: 'PENDING_REVIEW', parking_payment_under_review: true })
    ).toBe(STATUS_LABELS.PENDING_REVIEW);
  });
});
