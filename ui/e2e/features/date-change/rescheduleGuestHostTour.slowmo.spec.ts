import { expect, test } from '@playwright/test';

import {
  createRescheduleTourState,
  installGuestRescheduleTourMocks,
  installHostRescheduleTourMocks,
  rescheduleTourPaths,
} from './shared/rescheduleTourMocks';
import {
  closeRescheduleTourWindows,
  demoPause,
  launchRescheduleTourWindows,
  rescheduleTourTimeoutMs,
} from './shared/rescheduleTourVideo';
import {
  createParkingFlowState,
  e2ePropertyAccessPayload,
} from '../parking/shared/parkingFlowHarness';
import {
  PROPERTY_ID,
  createPropertyBookingParkingState,
  installPropertyBookingParkingMocks,
  propertyBookingParkingPaths,
} from '../parking/shared/propertyBookingParkingHarness';

/**
 * Slow-motion walkthrough of the Reschedulable cancellation policy, guest and host side.
 *
 *   bun run test:e2e:reschedule:tour           # headed, live watch, no files written
 *   bun run test:e2e:reschedule:tour:video     # same, plus a .webm per window
 *
 * Tests 1-2 run two windows side by side (`chromium-side-by-side`) so a recording shows
 * the guest and the host reacting to the same request. With `PLAYWRIGHT_RECORD_VIDEO=1`
 * each window's own video lands under `test-results/reschedule-tour/<scenario>/<role>/`.
 * Tests 3-5 are single-page scenarios (edge cases and the settings sheet); they run on
 * any headed project and get Playwright's own per-test video when that project records one.
 */

test.describe('@demo reschedule tour', () => {
  test('1 guest reschedules with a flat fee, host approves', async ({ page: _page }, testInfo) => {
    test.setTimeout(rescheduleTourTimeoutMs());
    test.skip(
      testInfo.project.name !== 'chromium-side-by-side',
      'Run this scenario with the chromium-side-by-side project.'
    );

    const state = createRescheduleTourState({ windowDays: 0, rescheduleFeePhp: 500 });
    const windows = await launchRescheduleTourWindows('approve');

    try {
      const { guestPage, hostPage } = windows;
      await installGuestRescheduleTourMocks(guestPage, state);
      await installHostRescheduleTourMocks(hostPage, state);

      // ---------------------------------------------------------------- guest: ask
      await guestPage.goto(rescheduleTourPaths.guestTrip);
      await expect(guestPage.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
        timeout: 20_000,
      });
      await expect(guestPage.getByText(/your new check-in can be any date/i)).toBeVisible();
      await demoPause(guestPage);

      await guestPage.getByRole('button', { name: 'Reschedule', exact: true }).click();
      await expect(guestPage.getByRole('heading', { name: 'Pick new dates' })).toBeVisible();
      await demoPause(guestPage);

      await guestPage.getByRole('button', { name: 'Next month' }).click();
      const days = guestPage.locator('button[aria-label$=", available"]');
      await days.nth(4).click();
      await demoPause(guestPage, 0.5);
      await days.nth(6).click();
      await demoPause(guestPage);
      await guestPage.getByRole('button', { name: 'Review' }).click();

      await expect(guestPage.getByRole('heading', { name: 'Review new dates' })).toBeVisible();
      await expect(guestPage.getByText('Stay payment moved to new dates')).toBeVisible();
      await expect(guestPage.getByText('Pet, extra and parking fees (not')).toBeVisible();
      await expect(guestPage.getByText('Reschedule fee', { exact: true })).toBeVisible();
      await demoPause(guestPage, 1.5);

      await expect(guestPage.getByRole('button', { name: 'Send request' })).toBeDisabled();
      await guestPage.getByRole('checkbox', { name: 'I understand the reschedule terms' }).click();
      await demoPause(guestPage);
      await guestPage.getByRole('button', { name: 'Send request' }).click();
      await expect(guestPage.getByText(/Reschedule requested:/i)).toBeVisible({ timeout: 15_000 });
      await demoPause(guestPage, 1.5);

      // ---------------------------------------------------------------- host: sees and approves
      await hostPage.goto(propertyBookingParkingPaths.bookingDetail);
      await expect(hostPage.getByRole('heading', { name: 'Maria Santos' })).toBeVisible({
        timeout: 15_000,
      });
      const hostDetails = hostPage.getByRole('button', { name: 'Details', exact: true });
      if (await hostDetails.isVisible()) await hostDetails.click();
      await expect(hostPage.getByRole('heading', { name: 'Reschedule' })).toBeVisible();
      await expect(hostPage.getByText('Guest asked to reschedule')).toBeVisible();
      await demoPause(hostPage, 1.5);

      await expect(hostPage.getByText('The guest confirmed these terms on')).toBeVisible();
      await demoPause(hostPage, 1.2);

      await hostPage.getByRole('button', { name: 'Approve change' }).click();
      await demoPause(hostPage);
      await hostPage.getByRole('button', { name: 'Approve and move dates' }).click();
      await expect(hostPage.getByText('Dates changed').first()).toBeVisible({ timeout: 15_000 });
      await demoPause(hostPage, 1.5);

      // ---------------------------------------------------------------- guest: sees it confirmed
      await guestPage.reload();
      await expect(guestPage.getByText('Your new dates are confirmed.')).toBeVisible({
        timeout: 20_000,
      });
      await demoPause(guestPage, 1.5);
    } finally {
      await closeRescheduleTourWindows(windows);
    }
  });

  test('2 host declines, guest picks other dates and succeeds', async ({
    page: _page,
  }, testInfo) => {
    test.setTimeout(rescheduleTourTimeoutMs());
    test.skip(
      testInfo.project.name !== 'chromium-side-by-side',
      'Run this scenario with the chromium-side-by-side project.'
    );

    const state = createRescheduleTourState();
    const windows = await launchRescheduleTourWindows('decline-retry');

    try {
      const { guestPage, hostPage } = windows;
      await installGuestRescheduleTourMocks(guestPage, state);
      await installHostRescheduleTourMocks(hostPage, state);

      await guestPage.goto(rescheduleTourPaths.guestTrip);
      await expect(guestPage.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
        timeout: 20_000,
      });
      await guestPage.getByRole('button', { name: 'Reschedule', exact: true }).click();
      await guestPage.getByRole('button', { name: 'Next month' }).click();
      const firstPick = guestPage.locator('button[aria-label$=", available"]');
      await firstPick.nth(4).click();
      await firstPick.nth(6).click();
      await guestPage.getByRole('button', { name: 'Review' }).click();
      await expect(guestPage.getByRole('heading', { name: 'Review new dates' })).toBeVisible();
      await guestPage.getByRole('checkbox', { name: 'I understand the reschedule terms' }).click();
      await guestPage.getByRole('button', { name: 'Send request' }).click();
      await expect(guestPage.getByText(/Reschedule requested:/i)).toBeVisible({ timeout: 15_000 });
      await demoPause(guestPage, 1.5);

      // ---------------------------------------------------------------- host: declines
      await hostPage.goto(propertyBookingParkingPaths.bookingDetail);
      await expect(hostPage.getByRole('heading', { name: 'Maria Santos' })).toBeVisible({
        timeout: 15_000,
      });
      const hostDetails = hostPage.getByRole('button', { name: 'Details', exact: true });
      if (await hostDetails.isVisible()) await hostDetails.click();
      await expect(hostPage.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
        timeout: 15_000,
      });
      await demoPause(hostPage);
      await hostPage.getByRole('button', { name: 'Decline' }).click();
      await hostPage
        .getByRole('textbox', { name: 'Message to the guest' })
        .fill('Those dates are already held for another guest. Please try a week later.');
      await demoPause(hostPage);
      await hostPage.getByRole('button', { name: 'Decline', exact: true }).click();
      await expect(hostPage.getByText('Request declined')).toBeVisible({ timeout: 15_000 });
      await demoPause(hostPage, 1.5);

      // ---------------------------------------------------------------- guest: sees the decline, retries
      await guestPage.reload();
      await expect(guestPage.getByText('Your host could not approve the reschedule.')).toBeVisible({
        timeout: 20_000,
      });
      await expect(
        guestPage.getByText(
          'Those dates are already held for another guest. Please try a week later.'
        )
      ).toBeVisible();
      await demoPause(guestPage, 1.5);

      await guestPage.getByRole('button', { name: 'Try other dates' }).click();
      await guestPage.getByRole('button', { name: 'Next month' }).click();
      const secondPick = guestPage.locator('button[aria-label$=", available"]');
      await secondPick.nth(10).click();
      await secondPick.nth(12).click();
      await guestPage.getByRole('button', { name: 'Review' }).click();
      await expect(guestPage.getByRole('heading', { name: 'Review new dates' })).toBeVisible();
      await guestPage.getByRole('checkbox', { name: 'I understand the reschedule terms' }).click();
      await guestPage.getByRole('button', { name: 'Send request' }).click();
      await expect(guestPage.getByText(/Reschedule requested:/i)).toBeVisible({ timeout: 15_000 });
      await demoPause(guestPage, 1.5);

      // ---------------------------------------------------------------- host: approves the retry
      await hostPage.reload();
      await expect(hostPage.getByRole('heading', { name: 'Maria Santos' })).toBeVisible({
        timeout: 15_000,
      });
      const hostDetailsAfterReload = hostPage.getByRole('button', { name: 'Details', exact: true });
      if (await hostDetailsAfterReload.isVisible()) await hostDetailsAfterReload.click();
      await expect(hostPage.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
        timeout: 15_000,
      });
      await hostPage.getByRole('button', { name: 'Approve change' }).click();
      await hostPage.getByRole('button', { name: 'Approve and move dates' }).click();
      await expect(hostPage.getByText('Dates changed').first()).toBeVisible({ timeout: 15_000 });
      await demoPause(hostPage, 1.5);
    } finally {
      await closeRescheduleTourWindows(windows);
    }
  });
});

test.describe('@demo reschedule edge cases', () => {
  test('3 a guest is blocked by the reschedule window', async ({ page }) => {
    const state = createRescheduleTourState({ windowDays: 30 });
    await installGuestRescheduleTourMocks(page, state);

    await page.goto(rescheduleTourPaths.guestTrip);
    await expect(page.getByRole('heading', { name: 'Reschedule' })).toBeVisible({
      timeout: 20_000,
    });
    await page.getByRole('button', { name: 'Reschedule', exact: true }).click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: 'Next month' }).click();
    const days = page.locator('button[aria-label$=", available"]');
    await days.nth(2).click();
    await days.nth(4).click();
    await page.getByRole('button', { name: 'Review' }).click();
    await expect(
      page.locator('[data-sonner-toast]').filter({ hasText: /must be on or before/i })
    ).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('heading', { name: 'Pick new dates' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Review new dates' })).toHaveCount(0);
  });

  test('4 a guest who already rescheduled cannot do it again', async ({ page }) => {
    const state = createRescheduleTourState({ changesUsed: 1 });
    await installGuestRescheduleTourMocks(page, state);

    await page.goto(rescheduleTourPaths.guestTrip);
    await expect(page.getByText('You have already rescheduled this booking.')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('link', { name: 'Message your host' })).toBeVisible();
  });

  test('5 the non-refundable cancel sheet points to reschedule instead', async ({ page }) => {
    const state = createRescheduleTourState();
    await installGuestRescheduleTourMocks(page, state);

    await page.goto(rescheduleTourPaths.guestTrip);
    await expect(
      page.getByText('This booking is non-refundable. You can reschedule your stay instead.')
    ).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    await expect(
      page.getByText(/No refund. This booking can be rescheduled instead/i)
    ).toBeVisible();
  });

  test('6 a host sets a flat reschedule fee and an any-date window', async ({ page }) => {
    const parkingState = createParkingFlowState();
    const propertyState = createPropertyBookingParkingState({ linked: false });
    await installPropertyBookingParkingMocks(page, parkingState, propertyState);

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

    let savedBody: Record<string, unknown> | null = null;
    await page.route('**/functions/v1/update-property**', async (route) => {
      savedBody = route.request().postDataJSON() as Record<string, unknown>;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ success: true, data: { property: {} } }),
      });
    });

    await page.goto(propertyBookingParkingPaths.propertySettings);
    await expect(page.getByText('Cancellation policy').first()).toBeVisible({ timeout: 20_000 });
    await page.locator('#section-cancellation').scrollIntoViewIfNeeded();
    await page.locator('#section-cancellation').getByRole('button', { name: 'Manage' }).click();

    await expect(page.getByText("If a guest can't make it, the booking is")).toBeVisible();
    await page.getByText('Reschedulable', { exact: true }).click();
    await expect(page.getByText('New check-in can be up to')).toBeVisible();

    await page.getByLabel('New check-in can be up to').click();
    await page.getByRole('option', { name: 'Any date, no limit' }).click();
    await page.getByLabel('Flat reschedule fee (optional)').fill('500');
    await expect(page.getByText('They pay again, if they reschedule by')).toBeVisible();
    await expect(page.getByText('Total to pay again')).toBeVisible();

    await page.getByRole('button', { name: 'Save', exact: true }).last().click();
    await page
      .getByRole('button', { name: /Save changes/i })
      .first()
      .click();

    await expect.poll(() => savedBody).not.toBeNull();
    const settings = (savedBody as unknown as { settings?: Record<string, unknown> }).settings;
    const policy = settings!.cancellationPolicy as Record<string, unknown>;
    expect(policy.rescheduleWindowDays).toBe(0);
    expect(policy.rescheduleFeePhp).toBe(500);
  });
});
