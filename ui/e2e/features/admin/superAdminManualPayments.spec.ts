import { expect, test } from '@playwright/test';

import {
  installManualPaymentsMocks,
  mockPlanReceipt,
  mockWaitingReceipt,
} from './shared/manualPaymentsHarness';
import { expectNoPageHorizontalOverflow } from '../../shared/layoutAssertions';

test.describe('@ci super admin manual payments', () => {
  test('approving a receipt sends the amount received', async ({ page }) => {
    const { reviewRequests } = await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    await expect(page.getByRole('heading', { name: 'Payment reviews' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('tab', { name: 'Waiting (2)' })).toBeVisible();
    await expect(page.getByText(mockPlanReceipt.organization.name)).toBeVisible();

    await page.getByRole('button', { name: /Test Guest/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(mockWaitingReceipt.referenceNumber)).toBeVisible();
    await expect(dialog.getByRole('img', { name: 'Payment receipt' })).toBeVisible();

    await dialog.getByRole('button', { name: 'Approve' }).click();
    const amount = dialog.getByLabel('Amount received');
    await expect(amount).toHaveValue('650');

    await amount.fill('600');
    await expect(dialog.getByRole('button', { name: 'Confirm payment' })).toBeDisabled();
    await amount.fill('650');
    await dialog.getByRole('button', { name: 'Confirm payment' }).click();

    await expect(dialog).toBeHidden();
    expect(reviewRequests).toEqual([
      { action: 'approve', receiptId: mockWaitingReceipt.id, amountReceived: 650 },
    ]);
  });

  test('rejecting needs a reason the payer will see', async ({ page }) => {
    const { reviewRequests } = await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews?kind=parking_booking');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reject' }).click();
    await expect(dialog.getByRole('button', { name: 'Reject receipt' })).toBeDisabled();

    await dialog.getByRole('button', { name: 'We did not receive this payment.' }).click();
    await dialog.getByRole('button', { name: 'Reject receipt' }).click();

    await expect(dialog).toBeHidden();
    expect(reviewRequests).toEqual([
      {
        action: 'reject',
        receiptId: mockWaitingReceipt.id,
        reason: 'We did not receive this payment.',
      },
    ]);
  });

  test('payment settings show the switch and the payee accounts', async ({ page }) => {
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-settings');

    await expect(page.getByRole('heading', { name: 'Payment settings' })).toBeVisible({
      timeout: 20_000,
    });
    const paymongo = page.getByRole('switch', { name: 'PayMongo checkout' });
    await expect(paymongo).not.toBeChecked();
    await expect(paymongo).toBeDisabled();
    await expect(
      page.getByText('Add the PayMongo keys on the server to turn this on.')
    ).toBeVisible();
    await expect(page.getByText('Kame Space Inc · 0917 000 0000')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add account' })).toBeVisible();
  });

  test('backing out of approve closes without an unsaved changes prompt', async ({ page }) => {
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await dialog.getByLabel('Note (optional)').fill('Checked against the bank app');
    await dialog.getByRole('button', { name: 'Back' }).click();
    await page.keyboard.press('Escape');

    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  });

  test('review queue fits a phone screen', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    await expect(page.getByRole('heading', { name: 'Payment reviews' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(
      page.getByText(mockWaitingReceipt.referenceNumber, { exact: false })
    ).toBeVisible();
    await expectNoPageHorizontalOverflow(page);
  });
});
