import { expect, test, type Page } from '@playwright/test';

import {
  createVoucherHostState,
  installVoucherRevealHostMocks,
  voucherHostPaths,
} from '../vouchers/shared/voucherRevealHarness';

async function openIntegrations(
  page: Page,
  secrets: { aiProviders: string[]; aiVerifyReady: boolean }
) {
  await installVoucherRevealHostMocks(page, createVoucherHostState(secrets));
  await page.goto(voucherHostPaths.settings);
  await expect(page.getByRole('heading', { name: 'Settings' }).first()).toBeVisible({
    timeout: 25_000,
  });
  const nav = page.getByRole('button', { name: 'Integrations' });
  if (await nav.isVisible().catch(() => false)) await nav.click();
  const section = page.locator('#section-integrations');
  await expect(section).toBeVisible({ timeout: 10_000 });
  return section;
}

test.describe('@ci host - AI services card', () => {
  for (const [provider, label] of [
    ['anthropic', 'Claude'],
    ['openai', 'OpenAI'],
  ]) {
    test(`a ${provider} key on the check chain enables the connection test`, async ({ page }) => {
      const section = await openIntegrations(page, {
        aiProviders: [provider],
        aiVerifyReady: true,
      });
      await expect(section.getByText(`${label} key configured`)).toBeAttached();
      await expect(section.getByText('Run a connection test')).toBeVisible();
      await expect(section.getByText('No API keys configured')).toHaveCount(0);
      await expect(section.getByRole('button', { name: 'Test connection' })).toBeEnabled();
    });
  }

  test('a provider the check chain skips reads as configured but cannot be tested', async ({
    page,
  }) => {
    const section = await openIntegrations(page, {
      aiProviders: ['anthropic'],
      aiVerifyReady: false,
    });
    await expect(section.getByText('No API keys configured')).toHaveCount(0);
    await expect(section.getByText('does not cover the configured provider')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Test connection' })).toBeDisabled();
  });

  test('no keys keeps the card unconfigured and verification disabled', async ({ page }) => {
    const section = await openIntegrations(page, { aiProviders: [], aiVerifyReady: false });
    await expect(section.getByText('No API keys configured')).toBeVisible();
    await expect(section.getByRole('button', { name: 'Test connection' })).toBeDisabled();
  });
});
