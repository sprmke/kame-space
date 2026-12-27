import { expect, test } from '@playwright/test';

import {
  MANUAL_RECEIPT_REFERENCE,
  manualReceiptSummary,
  RECEIPT_PNG,
} from '../../../shared/manualPaymentMocks';
import {
  continueToPayment,
  installPlansCheckoutMocks,
  openOrgPlansBilling,
  openUpgradeReview,
  PLAN_GROWTH,
  PLAN_STARTER,
} from '../shared/orgPlanCheckoutHarness';

test.describe('@ci org plan bank transfer payment', () => {
  test('an upgrade opens the bank transfer sheet and waits for the receipt check', async ({
    page,
  }) => {
    const state = await installPlansCheckoutMocks(page, {
      subscriptionPlanId: PLAN_STARTER,
      manualPayments: true,
    });

    await openOrgPlansBilling(page);
    await page.getByRole('tab', { name: 'Plans' }).click();
    await openUpgradeReview(page, 'Pro');
    await continueToPayment(page);

    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText('Coming soon')).toBeVisible();
    await expect(sheet.getByText('0917 000 0000')).toBeVisible();

    await sheet.getByLabel('Reference number').fill(MANUAL_RECEIPT_REFERENCE);
    await sheet.locator('#manual-pay-file').setInputFiles(RECEIPT_PNG);
    await sheet.getByRole('button', { name: 'Send receipt' }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText('We got your receipt and are checking it.')).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole('button', { name: /^(Pay now|Resume payment)/ })).toHaveCount(0);
    expect(state.checkoutCalls).toEqual([PLAN_GROWTH]);
    expect(state.manualPayment?.receipt?.status).toBe('submitted');
  });

  test('a rejected receipt asks the owner for a new one', async ({ page }) => {
    const state = await installPlansCheckoutMocks(page, {
      subscriptionPlanId: PLAN_STARTER,
      manualPayments: true,
    });
    state.manualPayment = {
      transactionId: 'txn-manual-e2e',
      planId: PLAN_GROWTH,
      amountPhp: 1000,
      receipt: manualReceiptSummary('rejected'),
    };

    await openOrgPlansBilling(page);
    await expect(page.getByText('Your last receipt was not accepted.')).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole('button', { name: 'Upload a new receipt' }).click();

    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await expect(sheet.getByText('The amount on the receipt does not match.')).toBeVisible();
    expect(state.checkoutCalls).toEqual([]);
  });

  test('a Free org buying its first plan sees the receipt check on Billing', async ({ page }) => {
    const state = await installPlansCheckoutMocks(page, {
      subscriptionPlanId: null,
      manualPayments: true,
    });

    await openOrgPlansBilling(page);
    await page.getByRole('tab', { name: 'Plans' }).click();
    await openUpgradeReview(page, 'Pro');
    await continueToPayment(page);

    const sheet = page.getByRole('dialog', { name: 'Pay by bank transfer' });
    await sheet.getByLabel('Reference number').fill(MANUAL_RECEIPT_REFERENCE);
    await sheet.locator('#manual-pay-file').setInputFiles(RECEIPT_PNG);
    await sheet.getByRole('button', { name: 'Send receipt' }).click();
    await expect(sheet).toBeHidden();

    await expect(page.getByText('We got your receipt and are checking it.')).toBeVisible({
      timeout: 15_000,
    });
    expect(state.manualPayment?.receipt?.status).toBe('submitted');
  });

  test('once PayMongo is back on, an old bank transfer row no longer drives Billing', async ({
    page,
  }) => {
    const state = await installPlansCheckoutMocks(page, {
      subscriptionPlanId: PLAN_STARTER,
      manualPayments: false,
    });
    state.manualPayment = {
      transactionId: 'txn-manual-e2e',
      planId: PLAN_GROWTH,
      amountPhp: 1000,
      receipt: manualReceiptSummary('rejected'),
    };

    await openOrgPlansBilling(page);
    await expect(page.getByRole('heading', { name: 'Payment history' })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText('Your last receipt was not accepted.')).toHaveCount(0);
  });
});
