import { expect, test, type Page } from '@playwright/test';

import {
  anchorMonthLabel,
  demoPause,
  installPricingMocks,
  pricingFixtures,
  PRICING_PATH,
} from './shared/pricingHarness';

/**
 * Visual capture for the Pricing & availability review. @demo — never CI.
 *
 *   PLAYWRIGHT_SHOTS_DIR=test-results/pricing-shots/before \
 *     bun run audit:pricing-shots
 *
 * Every scenario seeds the same fixtures, so a `before` and an `after` folder can be compared
 * side by side. The full-page shots include the shell so any layout regression outside the
 * module is visible too.
 */

const fx = pricingFixtures();
const OUT = process.env.PLAYWRIGHT_SHOTS_DIR ?? 'test-results/pricing-shots/current';

const dayCell = (page: Page, iso: string) => {
  const [, month, day] = iso.split('-').map(Number);
  const label = new Date(2000, month! - 1, day!).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });
  return page.getByRole('button', { name: new RegExp(`^${label},`) }).first();
};

const monthLabel = (short = false) => anchorMonthLabel(fx, short);

async function openMonth(page: Page) {
  const next = page.getByRole('button', { name: 'Next month' });
  for (let i = 0; i < 3; i += 1) {
    const long = await page
      .getByText(monthLabel(), { exact: true })
      .first()
      .isVisible()
      .catch(() => false);
    const short = await page
      .getByText(monthLabel(true), { exact: true })
      .first()
      .isVisible()
      .catch(() => false);
    if (long || short) return;
    await next.click();
  }
}

/** Screenshot with a short hold so CSS transitions have settled. */
async function shot(page: Page, name: string, opts: { fullPage?: boolean } = {}) {
  await demoPause(page, 1.2);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: opts.fullPage ?? false });
}

async function dragSelect(page: Page, startIso: string, endIso: string) {
  const a = await dayCell(page, startIso).boundingBox();
  const b = await dayCell(page, endIso).boundingBox();
  if (!a || !b) throw new Error('Day cells missing');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

async function openPricing(page: Page, opts: Parameters<typeof installPricingMocks>[1] = {}) {
  await installPricingMocks(page, opts);
  await page.goto(PRICING_PATH);
  await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('#weekday-rate')).toBeVisible();
  await demoPause(page, 1.5);
}

test.describe('@demo pricing shots', () => {
  test.describe.configure({ timeout: 180_000 });

  test('01 desktop 1440', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await openPricing(page);
    await shot(page, '1440-page', { fullPage: true });

    await openMonth(page);
    await shot(page, '1440-month', { fullPage: true });

    // Mixed weekday/weekend range: the rate dialog has to state what it will override.
    await dragSelect(page, fx.mixedRangeStart, fx.mixedRangeEnd);
    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await shot(page, '1440-date-modal-mixed');
    await page.keyboard.press('Escape');
    await demoPause(page, 1);

    // Two plain nights, the common path.
    await dragSelect(page, fx.selectStart, fx.selectEnd);
    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await shot(page, '1440-date-modal');
    await page.keyboard.press('Escape');
    await demoPause(page, 1);

    // A single holiday night: the modal names the rule (touch has no hover tooltip).
    await dayCell(page, fx.holidayNight).click();
    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await shot(page, '1440-date-modal-holiday');
    await page.keyboard.press('Escape');
    await demoPause(page, 1);

    await page.locator('#weekday-rate').fill('4200');
    const ratesCard = page.locator('section').filter({ hasText: 'Base rates' }).first();
    await ratesCard.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Save pricing' })).toBeVisible();
    await shot(page, '1440-save-dialog');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await demoPause(page, 0.8);

    await page.getByRole('button', { name: 'Channel sync' }).click();
    await expect(page.getByRole('heading', { name: 'Channel sync' })).toBeVisible();
    await shot(page, '1440-channels');
    await page.getByRole('button', { name: /^Airbnb/ }).click();
    await expect(page.getByRole('heading', { name: 'Airbnb', exact: true })).toBeVisible();
    await shot(page, '1440-channel-detail');
    await page.getByRole('button', { name: 'All channels' }).click();
    await page.keyboard.press('Escape');
    await demoPause(page, 0.8);

    await page.getByRole('button', { name: 'Smart Pricing' }).click();
    await page.getByRole('switch', { name: /Turn Smart Pricing (on|off)/ }).waitFor();
    await shot(page, '1440-smart-pricing-off');
    const enable = page.getByRole('switch', { name: 'Turn Smart Pricing on' });
    if (await enable.isVisible().catch(() => false)) {
      await enable.click();
      await page.getByText('Strength', { exact: true }).waitFor();
      await shot(page, '1440-smart-pricing-on');
    }
  });

  test('02 laptop 1024', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await openPricing(page);
    await openMonth(page);
    await shot(page, '1024-month', { fullPage: true });
  });

  test('03 tablet 768', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await openPricing(page);
    await shot(page, '768-page', { fullPage: true });
    await openMonth(page);
    await shot(page, '768-month', { fullPage: true });

    await dayCell(page, fx.mixedRangeStart).click();
    await dayCell(page, fx.mixedRangeEnd).click();
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'Set nightly rate' })
    ).toBeVisible();
    await shot(page, '768-date-sheet');
  });

  test('04 phone 375', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openPricing(page);
    await shot(page, '375-page', { fullPage: true });

    await openMonth(page);
    await shot(page, '375-month', { fullPage: true });

    await dayCell(page, fx.selectStart).click();
    await dayCell(page, fx.selectEnd).click();
    await expect(
      page.getByRole('dialog').getByRole('heading', { name: 'Set nightly rate' })
    ).toBeVisible();
    await shot(page, '375-date-sheet');
    await page.keyboard.press('Escape');
    await demoPause(page, 0.8);

    // Phone hero: one ··· menu, not a row of icons.
    await page.getByRole('button', { name: 'Pricing actions' }).click();
    await page.getByRole('option', { name: /Channel sync/ }).click();
    await expect(page.getByRole('heading', { name: 'Channel sync' })).toBeVisible();
    await shot(page, '375-channels');
  });

  test('05 weekend cheaper than weekday', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await openPricing(page, { weekendBelowWeekday: true });
    await openMonth(page);
    await shot(page, '1440-weekend-below-weekday', { fullPage: true });
  });

  test('06 block-only member', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await openPricing(page, {
      omitPermissions: ['pricing.rates:edit', 'pricing.smartPricing:edit'],
    });
    await openMonth(page);
    await shot(page, '1440-block-only-page', { fullPage: true });

    await dragSelect(page, fx.selectStart, fx.selectEnd);
    await expect(page.getByRole('heading', { name: 'Manage dates' })).toBeVisible();
    await shot(page, '1440-block-only-modal');
  });

  test('07 load failure', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await installPricingMocks(page, { pricingError: true });
    await page.goto(PRICING_PATH);
    // TanStack retries a failed first load, so wait for the alert rather than a fixed hold.
    await expect(page.getByRole('alert')).toBeVisible({ timeout: 60_000 });
    await shot(page, '1440-error', { fullPage: true });
  });

  test('09 leave prompt asks for the base-rate scope', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await installPricingMocks(page);
    await page.goto('/org/sample-stays-ph/property/solea-mactan');
    await page.getByRole('link', { name: 'Pricing & availability' }).click();
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await page.locator('#weekday-rate').fill('4200');
    await page.goBack();
    await expect(page.getByRole('heading', { name: 'Save your changes?' })).toBeVisible();
    await shot(page, '1440-leave-prompt');

    await page.getByRole('button', { name: 'Save & leave' }).click();
    const scope = page.getByRole('heading', { name: 'Save pricing' });
    const appeared = await scope
      .waitFor({ state: 'visible', timeout: 5_000 })
      .then(() => true)
      .catch(() => false);
    if (appeared) await shot(page, '1440-leave-scope');
  });

  test('08 smart pricing applied', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 950 });
    await openPricing(page, { smartPricing: true });
    await openMonth(page);
    await shot(page, '1440-smart-applied', { fullPage: true });
  });
});
