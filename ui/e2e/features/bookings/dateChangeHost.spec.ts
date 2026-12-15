import { expect, test } from '@playwright/test';

import { createParkingFlowState } from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_BOOKING_ID,
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../parking/shared/propertyBookingParkingHarness';

const BOOKING_OVERRIDES = {
  status: 'READY_FOR_CHECKIN',
  check_in_date: '12-25-2026',
  check_out_date: '12-27-2026',
  booking_rate: 12000,
  guest_date_change_count: 0,
  cancellation_policy_snapshot: {
    policy: {
      version: 2,
      presetId: 'moderate',
      tiers: [{ daysBefore: 3, refundPercent: 100 }],
      fallbackRefundPercent: 0,
      remedy: 'reschedule',
      rescheduleWindowDays: 180,
    },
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

test.describe('@ci @critical host date change approval', () => {
  test('a host approves a guest date change at the quoted total', async ({ page }) => {
    const parkingState = createParkingFlowState();
    const propertyState = createPropertyBookingParkingState({ linked: false });
    await installPropertyBookingParkingMocks(page, parkingState, propertyState, {
      bookingOverrides: BOOKING_OVERRIDES,
    });

    await page.route('**/rest/v1/booking_change_requests*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([OPEN_REQUEST]),
      });
    });

    let approvedBody: Record<string, unknown> | null = null;
    await page.route('**/functions/v1/respond-date-change-request**', async (route) => {
      approvedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            approved: true,
            booking: { id: OPEN_REQUEST.booking_id, status: 'PENDING_REVIEW' },
          },
        }),
      });
    });

    await page.goto(propertyBookingParkingPaths.bookingDetail);
    await expect(page.getByRole('heading', { name: 'Maria Santos' })).toBeVisible({
      timeout: 15_000,
    });

    await expect(page.getByRole('heading', { name: 'Date change' })).toBeVisible();
    await expect(page.getByText('Guest asked to change dates')).toBeVisible();
    await expect(page.getByText('Family trip moved a week later.')).toBeVisible();
    await expect(page.getByText('Paid carries over')).toBeVisible();

    await page.getByRole('button', { name: 'Approve change' }).click();
    await expect(page.getByRole('heading', { name: 'New stay total' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Approve and move dates' }).click();

    await expect(page.getByText('Dates changed')).toBeVisible({ timeout: 15_000 });
    expect(approvedBody).not.toBeNull();
    expect(approvedBody!.action).toBe('approve');
    // The reviewer must send the quote's total, not a client-invented amount.
    expect(Number(approvedBody!.approvedTotalPhp)).toBe(12000);
  });
});
