import { test, expect } from '@playwright/test';

import { createParkingFlowState, e2ePropertyAccessPayload } from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../parking/shared/propertyBookingParkingHarness';
import { guestTripMock } from '../guest-form/shared/guestTripMock';
import { GUEST_FORM_PROPERTY_SLUG, installGuestFormMocks } from '../guest-form/shared/guestFormHarness';
import { seedSupabaseAuthSession } from '../../shared/authSeam';

/**
 * Visual evidence for the screens this feature touched, in their previous state.
 * This spec is written to run against the `develop` build (no date change UI) and
 * is `@demo` only, so CI never runs it.
 *
 *   PLAYWRIGHT_PORT=4180 npx playwright test e2e/features/date-change/screenshots.before.spec.ts --project=chromium
 */
const OUT = 'test-results/screenshots/before';

const REFUND_POLICY = {
  version: 2,
  presetId: 'moderate',
  tiers: [{ daysBefore: 3, refundPercent: 100 }],
  fallbackRefundPercent: 0,
};

const BOOKING_OVERRIDES = {
  status: 'READY_FOR_CHECKIN',
  check_in_date: '12-25-2026',
  check_out_date: '12-27-2026',
  booking_rate: 12000,
  cancellation_policy_snapshot: {
    policy: REFUND_POLICY,
    capturedAt: '2026-11-01T00:00:00.000Z',
    capturedFrom: 'guest_form',
    propertyPolicyVersionId: 'policy-v1',
    rendered: {
      title: 'Moderate',
      description: 'Full refund of what you paid up to 3 days before check-in.',
      shortLabel: 'Free cancellation',
    },
    hash: 'e2e-refund-policy',
  },
};

function refundTrip() {
  const base = guestTripMock({ status: 'PENDING_DOCUMENTS' });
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
        title: 'Moderate',
        description: 'Full refund of what you paid up to 3 days before check-in.',
        shortLabel: 'Free cancellation',
        timeline: [{ daysBefore: 3, refundPercent: 100, label: '3 days before check-in' }],
      },
      nonRefundable: false,
      outcome: {
        ...base.cancellation.outcome,
        amountPaidPhp: 2000,
        refundablePaidPhp: 2000,
        retainedPhp: 0,
        refundDuePhp: 2000,
        nextDeadline: {
          daysBefore: 3,
          refundPercent: 100,
          deadlineIso: '2026-12-07T06:00:00.000Z',
          label: '3 days before check-in',
        },
        appliedRule: { kind: 'tier', label: '100% of what you paid, at least 3 days before check-in' },
      },
      canCancel: true,
      canRequest: false,
    },
  };
}

async function grantSettings(page: import('@playwright/test').Page) {
  await page.route('**/functions/v1/property-access**', async (route) => {
    const base = e2ePropertyAccessPayload();
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          ...base,
          permissions: [
            ...base.permissions,
            'settings.cancellationPolicy:edit',
            'settings.basicInfo:edit',
          ],
        },
      }),
    });
  });
  await page.route('**/functions/v1/list-properties**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          properties: [
            {
              id: PROPERTY_ID,
              name: 'Solea Mactan',
              slug: 'solea-mactan',
              type: 'condo',
              status: 'active',
              organizationId: 'org-e2e-001',
            },
          ],
        },
      }),
    });
  });
}

async function hostHarness(page: import('@playwright/test').Page) {
  const parkingState = createParkingFlowState();
  const propertyState = createPropertyBookingParkingState({ linked: false });
  const workflow = await installPropertyBookingParkingMocks(page, parkingState, propertyState, {
    bookingOverrides: BOOKING_OVERRIDES,
  });
  await grantSettings(page);
  return workflow;
}

test.describe('@demo date change screenshots (before)', () => {
  test('bookings list without request badges', async ({ page }) => {
    const workflow = await hostHarness(page);
    await page.route('**/functions/v1/list-bookings**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [workflow.booking], total: 1 }),
      });
    });
    await page.goto(`/org/sample-stays-ph/property/${GUEST_FORM_PROPERTY_SLUG}/bookings`);
    await expect(page.getByText('Maria Santos').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/bookings-list-1440.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({
      animations: 'disabled',
      path: `${OUT}/bookings-list-375.png`,
      fullPage: true,
    });
  });

  test('booking detail without the date change card', async ({ page }) => {
    await hostHarness(page);
    await page.goto(propertyBookingParkingPaths.bookingDetail);
    await expect(page.getByRole('heading', { name: 'Maria Santos' })).toBeVisible({
      timeout: 20_000,
    });
    await page.screenshot({
      animations: 'disabled',
      path: `${OUT}/booking-detail-1440.png`,
      fullPage: true,
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole('heading', { name: 'Maria Santos' })).toBeVisible();
    await page.screenshot({
      animations: 'disabled',
      path: `${OUT}/booking-detail-375.png`,
      fullPage: true,
    });
  });

  test('settings summary and Manage sheet', async ({ page }) => {
    await hostHarness(page);
    await page.goto(propertyBookingParkingPaths.propertySettings);
    const section = page.locator('#section-cancellation');
    await expect(section).toBeVisible({ timeout: 20_000 });
    await section.scrollIntoViewIfNeeded();
    await section.screenshot({ animations: 'disabled', path: `${OUT}/settings-summary-1440.png` });

    await section.getByRole('button', { name: 'Manage' }).click();
    await expect(page.getByText('Non-refundable').first()).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-1440.png` });

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByText('Non-refundable').first()).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-375.png` });
  });

  test('trip page with refund terms', async ({ page }) => {
    await seedSupabaseAuthSession(page, 'guest');
    await installGuestFormMocks(page);
    await page.route('**/functions/v1/get-guest-trip**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: refundTrip() }),
      });
    });

    await page.goto(
      `/properties/${GUEST_FORM_PROPERTY_SLUG}/trip?bookingId=guest-form-e2e-booking-001`
    );
    await expect(page.getByText('Moderate').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/trip-page-1440.png`, fullPage: true });

    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByRole('heading', { name: 'Cancel booking' })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/cancel-sheet-1440.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/cancel-sheet-375.png` });
  });
});
