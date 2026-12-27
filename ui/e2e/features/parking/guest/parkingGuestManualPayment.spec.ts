import { expect, type Page, test } from '@playwright/test';

import {
  MANUAL_RECEIPT_REFERENCE,
  manualReceiptSummary,
  RECEIPT_PNG,
} from '../../../shared/manualPaymentMocks';
import {
  createParkingFlowState,
  installParkingFlowMocks,
  type ParkingFlowState,
  parkingGuestStatusLabels,
  submitGuestParkingRequest,
} from '../shared/parkingFlowHarness';

async function openPaymentStep(page: Page, state: ParkingFlowState) {
  await submitGuestParkingRequest(page, { skipScreens: true });
  state.status = 'PENDING_PAYMENT';
  state.parkingId = 'parking-e2e-001';
  state.parkingLabel = 'Tower 1 · B2 · 12A';
  state.parkingSlug = 'slot-12a';
  state.paymentExpiresAt = new Date(Date.now() + 45 * 60_000).toISOString();
  state.broadcastResponse = 'claimed';
  const statusReady = page.waitForResponse(
    (res) => res.url().includes('/functions/v1/get-parking-booking-status') && res.ok()
  );
  await page.reload();
  await statusReady;
}

test.describe('@ci parking guest bank transfer payment', () => {
  test('pays by bank transfer and waits for the receipt check', async ({ page }) => {
    const state = createParkingFlowState();
    state.manualPayments = true;
    await installParkingFlowMocks(page, state);
    await openPaymentStep(page, state);

    await expect(
      page.getByRole('heading', { name: parkingGuestStatusLabels.payToConfirm })
    ).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: 'Pay now' }).click();

    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('listitem').filter({ hasText: 'Pay online' })).toHaveAttribute(
      'aria-disabled',
      'true'
    );
    await expect(sheet.getByText('Coming soon')).toBeVisible();
    await expect(sheet.getByText('0917 000 0000')).toBeVisible();

    await sheet.getByRole('button', { name: 'Send receipt' }).click();
    await expect(sheet.getByRole('alert')).toHaveText(
      'Enter the reference number from your receipt.'
    );
    await expect(sheet.getByLabel('Reference number')).toBeFocused();
    await expect(sheet.getByLabel('Reference number')).toHaveAttribute('aria-invalid', 'true');

    await sheet.getByLabel('Reference number').fill(MANUAL_RECEIPT_REFERENCE);
    await sheet.locator('#manual-pay-file').setInputFiles(RECEIPT_PNG);
    await expect(sheet.getByText(RECEIPT_PNG.name)).toBeVisible();

    const submitted = page.waitForRequest((req) =>
      req.url().includes('/functions/v1/submit-manual-payment')
    );
    await sheet.getByRole('button', { name: 'Send receipt' }).click();
    const request = await submitted;
    expect(request.headers()['content-type']).toContain('multipart/form-data');
    await expect(sheet).toBeHidden();

    await expect(page.getByRole('heading', { name: 'Checking your payment' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByText(`Receipt ${MANUAL_RECEIPT_REFERENCE} is being checked.`)
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Pay now' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Cancel/ })).toHaveCount(0);
  });

  test('a rejected receipt shows the reason and asks for a new one', async ({ page }) => {
    const state = createParkingFlowState();
    state.manualPayments = true;
    state.manualReceipt = manualReceiptSummary('rejected');
    await installParkingFlowMocks(page, state);
    await openPaymentStep(page, state);

    await expect(page.getByText('Your last receipt was not accepted')).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText('The amount on the receipt does not match.')).toBeVisible();
    await page.getByRole('button', { name: 'Upload a new receipt' }).click();

    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await expect(sheet.getByText('Your last receipt was not accepted')).toBeVisible();
  });

  test('closing the sheet after changing only the amount asks before dropping it', async ({
    page,
  }) => {
    const state = createParkingFlowState();
    state.manualPayments = true;
    await installParkingFlowMocks(page, state);
    await openPaymentStep(page, state);

    await page.getByRole('button', { name: 'Pay now' }).click({ timeout: 20_000 });
    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await sheet.getByLabel('Amount sent').fill('1');
    await page.keyboard.press('Escape');

    const prompt = page.getByRole('alertdialog');
    await expect(prompt).toBeVisible();
    await expect(prompt.getByRole('button', { name: /save/i })).toHaveCount(0);
    await prompt.getByRole('button', { name: 'Keep editing' }).click();
    await expect(sheet.getByLabel('Amount sent')).toHaveValue('1');
  });

  test('once online payment is back, an old rejected receipt no longer shows', async ({ page }) => {
    const state = createParkingFlowState();
    state.manualPayments = false;
    state.manualReceipt = manualReceiptSummary('rejected');
    await installParkingFlowMocks(page, state);
    await openPaymentStep(page, state);

    await expect(page.getByRole('button', { name: 'Pay now' })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Your last receipt was not accepted')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Upload a new receipt' })).toHaveCount(0);
  });
});
