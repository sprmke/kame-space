import { expect, test } from '@playwright/test';

import { manualReceiptSummary } from '../../../shared/manualPaymentMocks';
import {
  createParkingFlowState,
  installParkingFlowMocks,
  parkingFlowPaths,
} from '../shared/parkingFlowHarness';
import { setParkingScreenSuite } from '../shared/parkingScreenCapture';

test.describe('parking host payment under review @ci', () => {
  test('a bank transfer receipt being checked replaces the payment countdown', async ({ page }) => {
    setParkingScreenSuite('parking-host-payment-under-review');
    const state = createParkingFlowState();
    state.status = 'PENDING_PAYMENT';
    state.paymentExpiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
    state.manualReceipt = manualReceiptSummary('submitted');
    await installParkingFlowMocks(page, state);

    await page.goto(parkingFlowPaths.hostBookingDetail);
    await expect(page.getByText('Checking guest payment')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Checking payment', { exact: true })).toBeVisible();
    await expect(page.getByText('Awaiting guest payment')).toHaveCount(0);
    await expect(page.getByText('Guest must pay before this booking is confirmed.')).toHaveCount(0);

    await page.goto(parkingFlowPaths.hostBookings);
    await expect(page.getByText('Checking payment', { exact: true }).first()).toBeVisible({
      timeout: 10_000,
    });

    await page.goto(`${parkingFlowPaths.hostBookings}&view=calendar`);
    await expect(
      page.getByRole('button', { name: /Open booking for .*Checking payment/ }).first()
    ).toBeVisible({ timeout: 10_000 });
    await expect(page.getByRole('button', { name: /Awaiting payment/ })).toHaveCount(0);
  });

  test('the phone booking card names the payment status', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    const state = createParkingFlowState();
    state.status = 'PENDING_PAYMENT';
    state.paymentExpiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
    state.manualReceipt = manualReceiptSummary('submitted');
    await installParkingFlowMocks(page, state);

    await page.goto(parkingFlowPaths.hostBookings);
    await expect(
      page.getByRole('button', { name: /Open booking for .*Checking payment/ }).first()
    ).toBeVisible({ timeout: 10_000 });

    await page.goto(`${parkingFlowPaths.hostBookings}&view=calendar`);
    await page.getByText('26', { exact: true }).last().click({ force: true });
    await expect(
      page.getByRole('button', { name: /Open details for .*Checking payment/ }).first()
    ).toBeVisible({ timeout: 10_000 });
  });

  test('without a receipt the host still sees the payment countdown', async ({ page }) => {
    const state = createParkingFlowState();
    state.status = 'PENDING_PAYMENT';
    state.paymentExpiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
    await installParkingFlowMocks(page, state);

    await page.goto(parkingFlowPaths.hostBookingDetail);
    await expect(page.getByText('Awaiting guest payment')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText('Checking guest payment')).toHaveCount(0);
  });
});
