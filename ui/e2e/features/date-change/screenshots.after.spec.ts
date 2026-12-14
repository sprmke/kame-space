import { test, expect } from '@playwright/test';

import {
  createParkingFlowState,
  e2ePropertyAccessPayload,
} from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_BOOKING_ID,
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../parking/shared/propertyBookingParkingHarness';
import { guestTripMock } from '../guest-form/shared/guestTripMock';
import {
  GUEST_FORM_PROPERTY_SLUG,
  installGuestFormMocks,
} from '../guest-form/shared/guestFormHarness';
import { seedSupabaseAuthSession } from '../../shared/authSeam';

/**
 * Visual evidence for the date change feature (after state).
 * `@demo` is never CI. Run:
 *   npx playwright test e2e/features/date-change/screenshots.after.spec.ts --project=chromium
 */
const OUT = 'test-results/screenshots/after';

const POLICY = {
  version: 2,
  presetId: 'moderate',
  tiers: [{ daysBefore: 3, refundPercent: 100 }],
  fallbackRefundPercent: 0,
  remedy: 'reschedule',
  rescheduleWindowDays: 180,
};

const BOOKING_OVERRIDES = {
  status: 'READY_FOR_CHECKIN',
  check_in_date: '12-25-2026',
  check_out_date: '12-27-2026',
  booking_rate: 12000,
  guest_date_change_count: 0,
  date_change_requested_at: '2026-12-06T00:00:00.000Z',
  cancellation_policy_snapshot: {
    policy: POLICY,
    capturedAt: '2026-11-01T00:00:00.000Z',
    capturedFrom: 'guest_form',
    propertyPolicyVersionId: 'policy-v2',
    rendered: {
      title: 'Free date change',
      description: 'No refunds. Free date change up to 3 days before check-in.',
      shortLabel: 'Free date change',
    },
    hash: 'e2e-date-change-policy',
  },
};

const OPEN_REQUEST = {
  id: 'date-change-request-e2e',
  booking_id: PROPERTY_BOOKING_ID,
  property_id: PROPERTY_ID,
  kind: 'date_change',
  status: 'open',
  from_check_in: '12-25-2026',
  from_check_out: '12-27-2026',
  to_check_in: '2027-02-10',
  to_check_out: '2027-02-12',
  quote: {
    currentTotalPhp: 12000,
    newTotalPhp: 12000,
    carriedPhp: 3000,
    feePhp: 0,
    newBalancePhp: 9000,
  },
  approved_total_php: null,
  approved_fee_php: null,
  guest_note: 'Family trip moved a week later.',
  host_message: null,
  requested_at: '2026-12-06T00:00:00.000Z',
  resolved_at: null,
};

function paidTrip() {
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
        title: 'Free date change',
        description:
          'No refunds. Free date change up to 3 days before check-in, no changes after that.',
        shortLabel: 'Free date change',
        remedy: 'reschedule',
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
      windowEndYmd: '2027-06-08',
      windowDays: 180,
      changesUsed: 0,
      maxChanges: 1,
      deadlines: [{ daysBefore: 3, refundPercent: 100, deadlineIso: '2026-12-07T06:00:00.000Z' }],
      allowed: true,
      blockReason: null,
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
  await page.route('**/rest/v1/booking_change_requests*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([OPEN_REQUEST]),
    });
  });
  await page.route('**/functions/v1/respond-date-change-request**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { approved: true } }),
    });
  });
  return workflow;
}

test.describe('@demo date change screenshots (after)', () => {
  test('bookings list badge', async ({ page }) => {
    const workflow = await hostHarness(page);
    await page.route('**/functions/v1/list-bookings**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [workflow.booking], total: 1 }),
      });
    });
    await page.goto(`/org/sample-stays-ph/property/${GUEST_FORM_PROPERTY_SLUG}/bookings`);
    await expect(page.getByText('Reschedule requested').first()).toBeVisible({ timeout: 20_000 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/bookings-list-1440.png` });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/bookings-list-375.png`, fullPage: true });
  });

  test('booking detail request card', async ({ page }) => {
    await hostHarness(page);
    await page.goto(propertyBookingParkingPaths.bookingDetail);
    const card = page.locator('section').filter({ hasText: 'Guest asked to reschedule' });
    await expect(card).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Stay payment moved', { exact: true })).toBeVisible();
    await card.screenshot({ path: `${OUT}/booking-detail-card-1440.png`, animations: 'disabled' });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/booking-detail-1440.png`, fullPage: true });

    await page.setViewportSize({ width: 375, height: 812 });
    await expect(page.getByRole('heading', { name: 'Maria Santos' })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/booking-detail-375.png`, fullPage: true });
  });

  test('settings summary and Manage sheet', async ({ page }) => {
    await hostHarness(page);
    await page.goto(propertyBookingParkingPaths.propertySettings);
    const section = page.locator('#section-cancellation');
    await expect(section).toBeVisible({ timeout: 20_000 });
    await section.scrollIntoViewIfNeeded();
    await section.screenshot({ path: `${OUT}/settings-summary-1440.png` });

    await section.getByRole('button', { name: 'Manage' }).click();
    await expect(page.getByText("If a guest can't make it")).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-refund-1440.png` });

    await page.getByRole('radio', { name: /Reschedulable/ }).click();
    await expect(page.getByRole('radio', { name: /Reschedulable/ })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-date-change-1440.png` });
    await page.locator('[role="dialog"] .overflow-y-auto').first().evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-example-1440.png` });
    await page.getByLabel('Flat reschedule fee (optional)').fill('500');
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-flat-fee-1440.png` });
    await page.getByLabel('New check-in can be up to').scrollIntoViewIfNeeded();
    await page.getByLabel('New check-in can be up to').click();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-window-options-1440.png` });
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Save', exact: true }).last().click();

    await page.setViewportSize({ width: 375, height: 812 });
    await section.getByRole('button', { name: 'Manage' }).click();
    await expect(page.getByText("If a guest can't make it")).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/settings-sheet-375.png` });
  });

  test('trip page change dates card, sheet, and cancel note', async ({ page }) => {
    await seedSupabaseAuthSession(page, 'guest');
    await installGuestFormMocks(page);
    await page.route('**/functions/v1/get-guest-trip**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: paidTrip() }),
      });
    });
    await page.route('**/functions/v1/guest-date-change-quote**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            quote: {
              allowed: true,
              blockReason: null,
              available: true,
              conflictNights: [],
              carryPercent: 100,
              carriedPhp: 2000,
              feesNotCarriedPhp: 500,
              feePhp: 0,
              currentTotalPhp: 10000,
              newTotalPhp: 12000,
              newBalancePhp: 10000,
              notRefundedPhp: 0,
              nightsBefore: 2,
              nightsAfter: 2,
              windowEndYmd: '2027-06-08',
              warnings: [],
            },
          },
        }),
      });
    });

    await page.goto(
      `/properties/${GUEST_FORM_PROPERTY_SLUG}/trip?bookingId=guest-form-e2e-booking-001`
    );
    const section = page.locator('#change-dates');
    await expect(section).toBeVisible({ timeout: 20_000 });
    await section.scrollIntoViewIfNeeded();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/trip-page-1440.png`, fullPage: true });
    await section.screenshot({ path: `${OUT}/trip-change-card-1440.png` });

    await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Pick new dates' })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/trip-sheet-pick-1440.png` });

    await page.getByRole('button', { name: 'Next month' }).click();
    const days = page.locator('button[aria-label$=", available"]');
    await days.nth(4).click();
    await days.nth(6).click();
    await page.getByRole('button', { name: 'Review' }).click();
    await expect(page.getByRole('heading', { name: 'Review new dates' })).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/trip-sheet-review-1440.png` });

    await page.getByRole('checkbox', { name: 'I understand the reschedule terms' }).click();
    await page.setViewportSize({ width: 375, height: 812 });
    await page.screenshot({ animations: 'disabled', path: `${OUT}/trip-sheet-review-375.png` });
    await page.getByRole('button', { name: 'Back' }).click();
    await page.getByRole('button', { name: 'Cancel' }).click();
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(page.getByText(/No refund. This booking can be rescheduled instead/i)).toBeVisible();
    await page.screenshot({ animations: 'disabled', path: `${OUT}/cancel-sheet-375.png` });
  });
});
