import { expect, test } from '@playwright/test';

import { guestTripMock } from './shared/guestTripMock';
import { GUEST_FORM_PROPERTY_SLUG, installGuestFormMocks } from './shared/guestFormHarness';
import { seedSupabaseAuthSession } from '../../shared/authSeam';

const BOOKING_ID = 'guest-form-e2e-booking-001';

const DATE_CHANGE_QUOTE = {
  success: true,
  data: {
    quote: {
      allowed: true,
      blockReason: null,
      available: true,
      conflictNights: [],
      fingerprint: 'guest-date-change-quote-fp',
      carryPercent: 100,
      carriedPhp: 2000,
      feePhp: 0,
      currentTotalPhp: 10000,
      newTotalPhp: 12000,
      newBalancePhp: 10000,
      notRefundedPhp: 0,
      nightsBefore: 2,
      nightsAfter: 2,
      windowEndYmd: '2027-08-03',
      warnings: [],
    },
  },
};

function paidTripWithDateChange(status = 'PENDING_DOCUMENTS') {
  const base = guestTripMock({ status });
  return {
    ...base,
    payment: {
      ...base.payment,
      ratesConfirmed: true,
      bookingRate: 10000,
      downPayment: 2000,
      totalBalance: 8000,
      amountDue: 8000,
    },
    cancellation: {
      ...base.cancellation,
      policy: {
        ...base.cancellation.policy,
        title: 'Free date change',
        description:
          'No refunds. Free date change up to 3 days before check-in, no changes after that.',
        shortLabel: 'Free date change',
        remedy: 'reschedule' as const,
        timeline: [{ daysBefore: 3, refundPercent: 100, label: '3 days before check-in' }],
      },
      nonRefundable: true,
      outcome: {
        ...base.cancellation.outcome,
        amountPaidPhp: 2000,
        refundablePaidPhp: 2000,
        retainedPhp: 2000,
        refundDuePhp: 0,
        appliedRule: {
          kind: 'date_change_policy',
          label: 'No refund under the date change policy',
        },
      },
      canCancel: true,
      canRequest: false,
    },
    dateChange: {
      enabled: true,
      windowEndYmd: '2027-08-03',
      windowDays: 180,
      changesUsed: 0,
      maxChanges: 1,
      deadlines: [{ daysBefore: 3, refundPercent: 100, deadlineIso: '2026-12-07T06:00:00.000Z' }],
      allowed: true,
      blockReason: null,
      request: null as null | Record<string, unknown>,
    },
  };
}

test.describe('@ci @critical guest date change request', () => {
  test('a guest moves their stay once and sees the request waiting', async ({ page }) => {
    await seedSupabaseAuthSession(page, 'guest');
    await installGuestFormMocks(page);

    let openRequest: Record<string, unknown> | null = null;
    let postedBody: Record<string, unknown> | null = null;

    await page.route('**/functions/v1/get-guest-trip**', async (route) => {
      const payload = paidTripWithDateChange();
      payload.dateChange.request = openRequest;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: payload }),
      });
    });

    await page.route('**/functions/v1/guest-date-change-quote**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(DATE_CHANGE_QUOTE),
      });
    });

    await page.route('**/functions/v1/guest-date-change-request**', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.fulfill({ status: 405, body: '{}' });
        return;
      }
      postedBody = route.request().postDataJSON() as Record<string, unknown>;
      openRequest = {
        id: 'date-change-request-e2e',
        status: 'open',
        fromCheckIn: '2026-12-10',
        fromCheckOut: '2026-12-12',
        toCheckIn: '2027-01-12',
        toCheckOut: '2027-01-14',
        guestNote: null,
        hostMessage: null,
        requestedAt: '2026-12-06T00:00:00.000Z',
        approvedTotalPhp: null,
        approvedFeePhp: null,
      };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { request: { id: 'date-change-request-e2e' } },
        }),
      });
    });

    await page.goto(`/properties/${GUEST_FORM_PROPERTY_SLUG}/trip?bookingId=${BOOKING_ID}`);

    // The card states the deadline and the window before any action.
    await expect(page.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText(/You can reschedule once, and your host approves it/i)).toBeVisible();

    await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Pick new dates' })).toBeVisible();

    // Next month is always inside the 6 month window and has selectable days.
    await page.getByRole('button', { name: 'Next month' }).click();
    const days = page.locator('button[aria-label$=", available"]');
    await days.nth(4).click();
    await days.nth(6).click();
    await page.getByRole('button', { name: 'Review' }).click();

    await expect(page.getByRole('heading', { name: 'Review new dates' })).toBeVisible();
    await expect(page.getByText('New total (estimate)')).toBeVisible();
    await expect(page.getByText('Stay payment moved to new dates', { exact: true })).toBeVisible();

    await expect(page.getByRole('button', { name: 'Send request' })).toBeDisabled();
    await page.getByRole('checkbox', { name: 'I understand the reschedule terms' }).click();
    await page.getByRole('button', { name: 'Send request' }).click();

    await expect(page.getByText(/Reschedule requested:/i)).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Withdraw request' })).toBeVisible();

    expect(postedBody).not.toBeNull();
    expect(String(postedBody!.bookingId)).toBe(BOOKING_ID);
    expect(String(postedBody!.checkIn)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(postedBody!.checkOut)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(String(postedBody!.quoteFingerprint)).toBe('guest-date-change-quote-fp');
  });

  test('the cancel sheet says there is no refund and points to Reschedule', async ({ page }) => {
    await seedSupabaseAuthSession(page, 'guest');
    await installGuestFormMocks(page);
    await page.route('**/functions/v1/get-guest-trip**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: paidTripWithDateChange() }),
      });
    });

    await page.goto(`/properties/${GUEST_FORM_PROPERTY_SLUG}/trip?bookingId=${BOOKING_ID}`);

    await expect(
      page.getByText('This booking is non-refundable. You can reschedule your stay instead.')
    ).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('link', { name: /Reschedule instead/i })).toBeVisible();

    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/No refund. This booking can be rescheduled instead/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cancel booking' })).toBeVisible();
  });
});
