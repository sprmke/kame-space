import { type Page, expect, test } from '@playwright/test';

import {
  createParkingFlowState,
  e2ePropertyAccessPayload,
  e2ePropertyBookingRow,
} from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_BOOKING_ID,
  PROPERTY_ID,
  PROPERTY_SLUG,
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

async function openDetailWithRequest(
  page: Page,
  options: { permissions?: string[]; failLoads?: boolean } = {}
) {
  const parkingState = createParkingFlowState();
  const propertyState = createPropertyBookingParkingState({ linked: false });
  await installPropertyBookingParkingMocks(page, parkingState, propertyState, {
    bookingOverrides: BOOKING_OVERRIDES,
  });

  if (options.permissions) {
    const permissions = options.permissions;
    await page.route('**/functions/v1/property-access**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: { ...e2ePropertyAccessPayload(), accessKind: 'member', permissions },
        }),
      });
    });
  }

  // Fails every load (the app retries on its own) until the test calls `recover()`.
  let failing = Boolean(options.failLoads);
  await page.route('**/rest/v1/booking_change_requests*', async (route) => {
    if (failing) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'boom', code: 'XX000' }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([OPEN_REQUEST]),
    });
  });

  const posted: Array<Record<string, unknown>> = [];
  await page.route('**/functions/v1/respond-date-change-request**', async (route) => {
    posted.push(route.request().postDataJSON() as Record<string, unknown>);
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
  return {
    posted,
    recover: () => {
      failing = false;
    },
  };
}

test.describe('@ci host date change card access and states', () => {
  test('a stay editor without workflow or pricing access approves at the quote', async ({
    page,
  }) => {
    const { posted } = await openDetailWithRequest(page, {
      permissions: ['bookings:view', 'bookings.detail.stay:edit'],
    });

    await expect(page.getByText('Guest asked to change dates')).toBeVisible();
    await expect(page.getByText('Read only for your role.')).toHaveCount(0);
    await page.getByRole('button', { name: 'Approve change' }).click();
    await expect(page.getByLabel('New stay total')).toHaveCount(0);
    await page.getByRole('button', { name: 'Approve and move dates' }).click();

    await expect.poll(() => posted.length).toBe(1);
    expect(Number(posted[0].approvedTotalPhp)).toBe(12000);
  });

  test('a member without stay access sees the request read only', async ({ page }) => {
    await openDetailWithRequest(page, {
      permissions: ['bookings:view', 'bookings.detail.workflow:edit'],
    });

    await expect(page.getByText('Guest asked to change dates')).toBeVisible();
    await expect(page.getByText('Read only for your role.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve change' })).toHaveCount(0);
  });

  test('a failed load shows an error and retry brings the request back', async ({ page }) => {
    const { recover } = await openDetailWithRequest(page, { failLoads: true });

    await expect(
      page.getByRole('alert').filter({ hasText: 'Could not load date change requests' })
    ).toBeVisible({ timeout: 20_000 });
    recover();
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Guest asked to change dates')).toBeVisible();
  });

  for (const viewport of [
    { width: 375, height: 812 },
    { width: 768, height: 1024 },
  ]) {
    test(`date change actions have a 44px touch target at ${viewport.width}px`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await openDetailWithRequest(page);
      const details = page.getByRole('button', { name: 'Details', exact: true });
      if (await details.isVisible()) await details.click();
      await expect(page.getByRole('button', { name: 'Approve change' })).toBeVisible();

      for (const name of ['Approve change', 'Decline']) {
        const button = page.getByRole('button', { name, exact: true });
        await button.scrollIntoViewIfNeeded();
        const box = await button.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }

      // The longest label still shares the row evenly with Back.
      await page.getByRole('button', { name: 'Approve change' }).click();
      const back = await page.getByRole('button', { name: 'Back', exact: true }).boundingBox();
      const approve = await page
        .getByRole('button', { name: 'Approve and move dates' })
        .boundingBox();
      expect(approve?.height ?? 0).toBeGreaterThanOrEqual(44);
      expect(Math.abs((back?.width ?? 0) - (approve?.width ?? 0))).toBeLessThanOrEqual(8);
    });
  }

  test('the bookings list on a phone shows the date change badge', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const parkingState = createParkingFlowState();
    const propertyState = createPropertyBookingParkingState({ linked: false });
    await installPropertyBookingParkingMocks(page, parkingState, propertyState, {
      bookingOverrides: BOOKING_OVERRIDES,
    });
    const listRow = e2ePropertyBookingRow({
      ...BOOKING_OVERRIDES,
      date_change_requested_at: '2026-12-06T00:00:00.000Z',
    });
    await page.route('**/functions/v1/list-bookings**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: [listRow], total: 1 }),
      });
    });

    await page.goto(`/org/sample-stays-ph/property/${PROPERTY_SLUG}/bookings`);
    await expect(page.getByText('Date change requested').first()).toBeVisible({
      timeout: 15_000,
    });
  });
});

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
