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

  test('receipt rows show a focus ring when reached by keyboard', async ({ page }) => {
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    const row = page.getByRole('button', { name: /Test Guest/ });
    await expect(row).toBeVisible({ timeout: 20_000 });
    const shadow = () => row.evaluate((el) => getComputedStyle(el).boxShadow);
    const resting = await shadow();
    await row.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(row).toBeFocused();
    await expect.poll(shadow).not.toBe(resting);
  });

  test('rejecting needs a reason the payer will see', async ({ page }) => {
    const { reviewRequests } = await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews?kind=parking_booking');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Reject' }).click();
    await expect(dialog.getByRole('button', { name: 'Reject receipt' })).toBeDisabled();

    const preset = dialog.getByRole('button', { name: 'We did not receive this payment.' });
    await expect(preset).toHaveAttribute('aria-pressed', 'false');
    await preset.click();
    await expect(preset).toHaveAttribute('aria-pressed', 'true');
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

  test('saving accounts leaves the card clean once the server tidies the text', async ({
    page,
  }) => {
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-settings');
    await page.getByRole('button', { name: 'Add account' }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Account name').fill('Kame  Space   Test');
    await dialog.getByLabel('Mobile number').fill('0917 111 2222');
    await dialog.getByRole('button', { name: 'Add account' }).click();

    const save = page
      .locator('form', { has: page.locator('#manual-payment-instructions') })
      .getByRole('button', { name: 'Save', exact: true });
    await save.click();
    await expect(page.getByText('Kame Space Test · 0917 111 2222')).toBeVisible();
    await expect(save).toBeDisabled();
  });

  test('backing out of approve keeps the note and closing still asks to discard', async ({
    page,
  }) => {
    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await dialog.getByLabel('Note (optional)').fill('Checked against the bank app');
    await dialog.getByRole('button', { name: 'Back' }).click();
    await page.keyboard.press('Escape');

    const prompt = page.getByRole('alertdialog');
    await expect(prompt.getByText('Discard your changes?')).toBeVisible();
    await prompt.getByRole('button', { name: 'Keep editing' }).click();
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await expect(dialog.getByLabel('Note (optional)')).toHaveValue('Checked against the bank app');
  });

  test('a receipt that fails to load offers to try again', async ({ page }) => {
    await installManualPaymentsMocks(page, { failDetailRequests: 2 });
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Could not load this receipt.')).toBeVisible({ timeout: 20_000 });
    await dialog.getByRole('button', { name: 'Try again' }).click();
    await expect(dialog.getByText(mockWaitingReceipt.referenceNumber)).toBeVisible();
  });

  test('a receipt image that does not load can be loaded again with a fresh link', async ({
    page,
  }) => {
    await installManualPaymentsMocks(page, { failReceiptImage: true });
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Could not show the receipt image.')).toBeVisible({
      timeout: 20_000,
    });
    await expect(dialog.getByRole('img', { name: 'Payment receipt' })).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: /Open receipt/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Load again' }).click();
    await expect(dialog.getByRole('img', { name: 'Payment receipt' })).toBeVisible();
    await expect(dialog.getByRole('link', { name: 'Payment receipt' })).toBeFocused();
    await expect(dialog.getByText('Could not show the receipt image.')).toHaveCount(0);
  });

  test('a failed Load more keeps the loaded receipts', async ({ page }) => {
    await installManualPaymentsMocks(page, { failNextPage: true });
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: 'Load more' }).click({ timeout: 20_000 });
    await expect(page.getByText('Could not load more receipts.')).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('button', { name: /Test Guest/ })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible();
  });

  test('the open receipt lives in the URL and closing clears it', async ({ page }) => {
    await installManualPaymentsMocks(page);
    await page.goto(`/admin/pricing/payment-reviews?receipt=${mockPlanReceipt.id}`);

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(mockPlanReceipt.referenceNumber)).toBeVisible({
      timeout: 20_000,
    });
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(page).not.toHaveURL(/receipt=/);

    await page.getByRole('button', { name: /Test Guest/ }).click();
    await expect(page).toHaveURL(new RegExp(`receipt=${mockWaitingReceipt.id}`));
  });

  test('a receipt reviewed by someone else shows its result instead of the buttons', async ({
    page,
  }) => {
    await installManualPaymentsMocks(page, { reviewedElsewhere: true });
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await dialog.getByRole('button', { name: 'Confirm payment' }).click();

    await expect(dialog.getByRole('alert')).toHaveText('This receipt was already reviewed.');
    await expect(dialog.getByText('Payment applied')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Approve' })).toHaveCount(0);
  });

  test('an already reviewed receipt hides the buttons even when the refresh fails', async ({
    page,
  }) => {
    await installManualPaymentsMocks(page, {
      reviewedElsewhere: true,
      failRefreshAfterReview: true,
    });
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await dialog.getByRole('button', { name: 'Confirm payment' }).click();

    await expect(dialog.getByRole('alert')).toHaveText('This receipt was already reviewed.');
    await expect(dialog.getByRole('button', { name: 'Refresh' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Approve' })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Reject' })).toHaveCount(0);
  });

  test('closing with an edited amount asks to discard, never to approve', async ({ page }) => {
    const { reviewRequests } = await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');

    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    await dialog.getByLabel('Amount received').fill('700');
    await page.keyboard.press('Escape');

    const prompt = page.getByRole('alertdialog');
    await expect(prompt.getByText('Discard your changes?')).toBeVisible();
    await expect(prompt.getByRole('button', { name: /save/i })).toHaveCount(0);
    await prompt.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(reviewRequests).toEqual([]);
  });

  test('phone actions are big enough to tap and the high amount warning is linked', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await installManualPaymentsMocks(page, { paymongoConfigured: true });
    await page.goto('/admin/pricing/payment-settings');
    await page.getByRole('switch', { name: 'PayMongo checkout' }).click({ timeout: 20_000 });
    const confirm = page.getByRole('alertdialog');
    for (const name of ['Cancel', 'Turn on']) {
      const button = confirm.getByRole('button', { name });
      await expect
        .poll(async () => (await button.boundingBox())?.height ?? 0)
        .toBeGreaterThanOrEqual(44);
    }
    await confirm.getByRole('button', { name: 'Cancel' }).click();

    await page.route('**/functions/v1/manual-payment-reviews**', (route) =>
      route.fulfill({ status: 500, json: { success: false, error: 'Server error' } })
    );
    await page.goto('/admin/pricing/payment-reviews');
    const retry = page.getByRole('button', { name: 'Retry' });
    await expect(retry).toBeVisible({ timeout: 20_000 });
    await expect
      .poll(async () => (await retry.boundingBox())?.height ?? 0)
      .toBeGreaterThanOrEqual(44);
    await page.unrouteAll({ behavior: 'ignoreErrors' });

    await installManualPaymentsMocks(page);
    await page.goto('/admin/pricing/payment-reviews');
    await page.getByRole('button', { name: /Test Guest/ }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Approve' }).click();
    const amount = dialog.getByLabel('Amount received');
    await amount.fill('2000');
    await expect(amount).toHaveAccessibleDescription(/much more than/);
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
