import { expect, test, type Page } from '@playwright/test';

import {
  createVoucherHostState,
  installVoucherRevealHostMocks,
  voucherHostPaths,
} from '../vouchers/shared/voucherRevealHarness';

async function openIntegrations(page: Page, aiProviders: string[]) {
  await installVoucherRevealHostMocks(page, createVoucherHostState({ aiProviders }));
  await page.goto(voucherHostPaths.settings);
  await expect(page.getByRole('heading', { name: 'Settings' }).first()).toBeVisible({
    timeout: 25_000,
  });
  await page.getByRole('button', { name: 'Integrations' }).click();
  await expect(page.locator('#section-integrations')).toBeVisible({ timeout: 10_000 });
}

test.describe('@ci host - AI services card', () => {
  for (const provider of ['anthropic', 'openai']) {
    test(`a ${provider}-only setup reads as configured`, async ({ page }) => {
      await openIntegrations(page, [provider]);
      const section = page.locator('#section-integrations');
      await expect(section.getByText('Run a connection test')).toBeVisible();
      await expect(section.getByText('No API keys configured')).toHaveCount(0);
      await expect(section.getByRole('button', { name: 'Test connection' })).toBeEnabled();
    });
  }

  test('no keys keeps the card unconfigured and verification disabled', async ({ page }) => {
    await openIntegrations(page, []);
    const section = page.locator('#section-integrations');
    await expect(section.getByText('No API keys configured')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Test connection' })).toBeDisabled();
  });
});
