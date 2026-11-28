import { expect, test, type Page } from '@playwright/test';

import {
  anchorMonthLabel,
  demoPause,
  installPricingMocks,
  pricingFixtures,
  PRICING_PATH,
} from './shared/pricingHarness';

/**
 * Slow-motion walkthrough of property Pricing & Availability. @demo — headed, never CI.
 *
 *   bun run test:e2e:pricing:tour:video
 *
 * One scenario per flow so each recorded video is watchable on its own. Videos land in
 * `test-results/playwright/<scenario>/video.webm`.
 */

const fx = pricingFixtures();
const MONTH_LABEL = anchorMonthLabel(fx);
const MONTH_LABEL_SHORT = anchorMonthLabel(fx, true);

/** The header shows `MMMM yyyy` on desktop and `MMM yyyy` below `lg`. */
async function monthVisible(page: Page): Promise<boolean> {
  for (const label of [MONTH_LABEL, MONTH_LABEL_SHORT]) {
    if (
      await page
        .getByText(label, { exact: true })
        .first()
        .isVisible()
        .catch(() => false)
    ) {
      return true;
    }
  }
  return false;
}

const dayCell = (page: Page, iso: string) => {
  const [, month, day] = iso.split('-').map(Number);
  const label = new Date(2000, month! - 1, day!).toLocaleDateString('en-US', {
    month: 'long',
    day: 'numeric',
  });
  return page.getByRole('button', { name: new RegExp(`^${label},`) }).first();
};

async function openAnchorMonth(page: Page) {
  const next = page.getByRole('button', { name: 'Next month' });
  for (let i = 0; i < 3; i += 1) {
    if (await monthVisible(page)) return;
    await next.click();
    await demoPause(page, 0.4);
  }
}

async function dragSelect(page: Page, startIso: string, endIso: string) {
  const a = await dayCell(page, startIso).boundingBox();
  const b = await dayCell(page, endIso).boundingBox();
  if (!a || !b) throw new Error('Day cells missing');
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
  await demoPause(page, 0.5);
}

const DASHBOARD_PATH = '/org/sample-stays-ph/property/solea-mactan';

/**
 * Enter through the dashboard link so the browser back button is an in-app (router) pop,
 * which is what the unsaved-changes guard intercepts. Direct `goto` would leave the app.
 */
const openPricing = async (page: Page, viaDashboard = true) => {
  if (viaDashboard) {
    await page.goto(DASHBOARD_PATH);
    await page.getByRole('link', { name: 'Pricing & availability' }).click();
  } else {
    await page.goto(PRICING_PATH);
  }
  await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
    timeout: 60_000,
  });
  await demoPause(page, 1);
};

test.describe('@demo pricing tour', () => {
  test.use({ viewport: { width: 1440, height: 960 } });
  // Slow-motion recording on a loaded machine: the recorded run is not a CI budget.
  test.describe.configure({ timeout: 420_000 });

  test('01 calendar, rates and date modal', async ({ page }) => {
    test.setTimeout(420_000);
    await installPricingMocks(page);
    await openPricing(page);

    await test.step('summary cards', async () => {
      for (const title of ['Base rate', 'Weekend premium', 'Custom dates', 'Due at booking']) {
        await expect(page.getByText(title, { exact: true })).toBeVisible();
        await demoPause(page, 0.35);
      }
    });

    await test.step('month with stays', async () => {
      await openAnchorMonth(page);
      await demoPause(page, 0.8);
    });

    await test.step('night price tooltip', async () => {
      await dayCell(page, fx.selectStart).hover();
      await expect(page.getByText('/ night').first()).toBeVisible();
      await demoPause(page, 1.2);
      await page.mouse.move(10, 10);
    });

    await test.step('booked stay', async () => {
      const pill = page.getByRole('button', { name: /Open booking for Maria Santos/ }).first();
      await pill.hover();
      await demoPause(page, 1.2);
      await pill.click();
      await expect(page.getByRole('heading', { name: 'Booking Details' })).toBeVisible();
      await demoPause(page, 1.4);
      await page.keyboard.press('Escape');
      await demoPause(page, 0.5);
    });

    await test.step('custom rate for two nights', async () => {
      await dragSelect(page, fx.selectStart, fx.selectEnd);
      await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
      await expect(page.getByText('2 nights', { exact: true })).toBeVisible();
      await demoPause(page, 1.4);
      await page.locator('#custom-nightly-price').fill('4500');
      await demoPause(page, 0.6);
      await page.getByRole('button', { name: 'Apply', exact: true }).click();
      await page.getByText('Pricing saved').first().waitFor({ state: 'visible' });
      await demoPause(page, 1);
      await expect(dayCell(page, fx.selectStart)).toHaveAttribute(
        'aria-label',
        /4,500.*custom rate/
      );
      await demoPause(page, 1.2);
    });

    await test.step('block and unblock', async () => {
      await dragSelect(page, fx.selectStart, fx.selectEnd);
      await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
      await page.getByRole('button', { name: 'Block', exact: true }).click();
      const blocked = dayCell(page, fx.selectStart);
      await expect(blocked).toHaveAttribute('aria-label', /blocked/);
      await page.getByText('Pricing saved').first().waitFor({ state: 'visible' });
      await expect(blocked).toHaveAttribute('aria-label', /blocked/);
      await demoPause(page, 1);

      await blocked.click();
      await expect(page.getByRole('heading', { name: 'Blocked dates' })).toBeVisible();
      await demoPause(page, 1.2);
      await page.getByRole('button', { name: 'Unblock', exact: true }).click();
      await page.getByText('Pricing saved').first().waitFor({ state: 'visible' });
      await demoPause(page, 1);
    });

    await test.step('base rates save scope', async () => {
      const ratesCard = page.locator('section').filter({ hasText: 'Base rates' }).first();
      await page.locator('#weekday-rate').fill('4200');
      await demoPause(page, 0.8);
      await ratesCard.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.getByRole('heading', { name: 'Save pricing' })).toBeVisible();
      await demoPause(page, 1.4);
      await page.getByRole('radio', { name: 'This month only' }).click();
      await demoPause(page, 0.6);
      await page.getByRole('button', { name: 'Save', exact: true }).last().click();
      await page.getByText('Pricing saved').first().waitFor({ state: 'visible' });
      await demoPause(page, 1);
    });

    await test.step('unsaved changes guard', async () => {
      await page.locator('#weekday-rate').fill('4300');
      await page.goBack();
      await expect(page.getByRole('heading', { name: 'Save your changes?' })).toBeVisible();
      await demoPause(page, 1.6);
      await page.getByRole('button', { name: 'Keep editing' }).click();
      await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible();
      await page.locator('#weekday-rate').fill('4200');
      await page.locator('#weekend-rate').click();
      await demoPause(page, 0.6);
    });
  });

  test('02 channel sync', async ({ page }) => {
    test.setTimeout(420_000);
    await installPricingMocks(page);
    await openPricing(page);

    await page.getByRole('button', { name: 'Channel sync' }).click();
    await expect(page.getByRole('heading', { name: 'Channel sync' })).toBeVisible();
    await demoPause(page, 1.6);

    await expect(page.getByRole('button', { name: /^Airbnb/ })).toBeVisible();
    await demoPause(page, 1);
    await page.getByRole('button', { name: /^Airbnb/ }).click();
    await expect(page.getByRole('heading', { name: 'Airbnb', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Get dates from Airbnb/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Send dates to Airbnb/ })).toBeVisible();
    await demoPause(page, 2);

    await page.getByRole('button', { name: /Copy Airbnb export link/ }).click();
    await demoPause(page, 1);
    await page.getByRole('button', { name: 'All channels' }).click();
    await demoPause(page, 0.8);

    // Unsaved paste guard.
    await page.getByRole('button', { name: /^Agoda/ }).click();
    await page.locator('#channel-url').fill('https://www.agoda.com/ical/demo.ics');
    await demoPause(page, 0.8);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Discard your changes?' })).toBeVisible();
    await demoPause(page, 1.8);
    await page.getByRole('button', { name: 'Keep editing' }).first().click();
    await demoPause(page, 0.6);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('heading', { name: 'Discard your changes?' })).toBeVisible();
    await page.getByRole('button', { name: 'Discard' }).click();
    await demoPause(page, 0.8);
  });

  test('03 smart pricing', async ({ page }) => {
    test.setTimeout(420_000);
    await installPricingMocks(page);
    await openPricing(page);

    await page.getByRole('button', { name: 'Smart Pricing' }).click();
    await demoPause(page, 1.6);

    await page.getByRole('switch', { name: 'Turn Smart Pricing on' }).click();
    await expect(page.getByText('Strength', { exact: true })).toBeVisible();
    await demoPause(page, 1.4);

    await page.getByRole('button', { name: /Bold/ }).click();
    await demoPause(page, 0.8);
    await page.getByRole('button', { name: 'When I approve' }).click();
    await demoPause(page, 0.8);
    await page.locator('input[aria-label="Minimum nightly price"]').fill('3200');
    await page.locator('input[aria-label="Maximum nightly price"]').click();
    await demoPause(page, 1.4);
    await page.keyboard.press('Escape');
    await demoPause(page, 0.8);
  });

  test('04 phone and tablet', async ({ page }) => {
    test.setTimeout(420_000);
    await installPricingMocks(page);
    await page.setViewportSize({ width: 375, height: 812 });
    await openPricing(page, false);
    await demoPause(page, 1.4);

    await openAnchorMonth(page);
    await demoPause(page, 1);

    // Two-tap range selection on touch.
    await dayCell(page, fx.selectStart).click();
    await demoPause(page, 0.8);
    await dayCell(page, fx.selectEnd).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await demoPause(page, 2);
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(780);
    await page.keyboard.press('Escape');
    await demoPause(page, 1);

    // Tablet.
    await page.setViewportSize({ width: 768, height: 1024 });
    await demoPause(page, 1.6);
    await expect(page.getByRole('list', { name: 'Pricing legend' })).toBeVisible();
    await demoPause(page, 1.4);
  });
});
