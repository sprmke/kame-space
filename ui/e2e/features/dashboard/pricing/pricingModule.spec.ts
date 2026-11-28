import { expect, test, type Page } from '@playwright/test';

import {
  addMonths,
  anchorMonthLabel,
  installPricingMocks,
  pricingFixtures,
  PRICING_PATH,
} from './shared/pricingHarness';

/*
 * Pricing & Availability — property level, end to end against mocked edge functions.
 *
 * Covers the calendar (booked pills, blocks, OTA-synced nights, overrides, holidays), the
 * date modal (rate / block / unblock), the base-rate save dialog, the unsaved-changes guard,
 * Channel Sync, Smart Pricing and permission gating.
 */

// The pricing route compiles the calendar, channel sync and Smart Pricing chunks on first
// visit. 45s is tight on a loaded machine (and on a cold CI shard), so give it headroom.
test.describe.configure({ timeout: 90_000 });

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
const MONTH_KEY = fx.anchorMonthKey;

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
  }
}

async function dragSelect(page: Page, startIso: string, endIso: string) {
  const start = dayCell(page, startIso);
  const end = dayCell(page, endIso);
  const a = await start.boundingBox();
  const b = await end.boundingBox();
  if (!a || !b) throw new Error('Day cells are not visible');

  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 10 });
  await page.mouse.up();
}

test.describe('@ci pricing calendar', () => {
  test('shows stats, booked stays, blocks, synced nights and custom rates', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);

    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    // Summary cards.
    await expect(page.getByText('Base rate', { exact: true })).toBeVisible();
    await expect(page.getByText('Weekend premium', { exact: true })).toBeVisible();
    await expect(page.getByText('Custom dates', { exact: true })).toBeVisible();
    await expect(page.getByText('Due at booking', { exact: true })).toBeVisible();

    await openAnchorMonth(page);

    // A real stay pill, and the modal it opens.
    const stayPill = page.getByRole('button', { name: /Open booking for Maria Santos/ });
    await expect(stayPill.first()).toBeVisible();
    await stayPill.first().click();
    await expect(page.getByRole('heading', { name: 'Booking Details' })).toBeVisible();
    await page.keyboard.press('Escape');

    // Manual block.
    await expect(dayCell(page, fx.blockedNight)).toHaveAttribute('aria-label', /blocked/);

    // OTA-synced night is read-only and announced as synced.
    await expect(dayCell(page, fx.importedNight)).toHaveAttribute(
      'aria-label',
      /synced from OTA calendar/
    );

    // Custom override renders the override amount.
    await expect(dayCell(page, fx.overrideNight)).toHaveAttribute('aria-label', /custom rate/);

    // Holiday night carries the holiday marker.
    await expect(dayCell(page, fx.holidayNight)).toHaveAttribute('aria-label', /holiday/);

    // Legend is desktop-only by design.
    await expect(page.getByRole('list', { name: 'Pricing legend' })).toBeVisible();
  });

  test('sets a custom nightly rate for a range', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await openAnchorMonth(page);

    await dragSelect(page, fx.selectStart, fx.selectEnd);

    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await expect(page.getByText('2 nights', { exact: true })).toBeVisible();

    const input = page.locator('#custom-nightly-price');
    await input.fill('4500');
    await page.getByRole('button', { name: 'Apply', exact: true }).click();

    await expect(page.getByText('Pricing saved')).toBeVisible();
    await expect(dayCell(page, fx.selectStart)).toHaveAttribute('aria-label', /4,500.*custom rate/);
  });

  test('blocks a range and unblocks it again', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await openAnchorMonth(page);

    await dragSelect(page, fx.selectStart, fx.selectEnd);
    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    await page.getByRole('button', { name: 'Block', exact: true }).click();
    await expect(page.getByText('Pricing saved')).toBeVisible();

    const blocked = dayCell(page, fx.selectStart);
    await expect(blocked).toHaveAttribute('aria-label', /blocked/);

    await blocked.click();
    await expect(page.getByRole('heading', { name: 'Blocked dates' })).toBeVisible();
    await page.getByRole('button', { name: 'Unblock', exact: true }).click();

    await expect(page.getByText('Pricing saved')).toBeVisible();
    await expect(dayCell(page, fx.selectStart)).not.toHaveAttribute('aria-label', /blocked/);
  });

  test('saves base rates through the scope dialog', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    const ratesCard = page.locator('section').filter({ hasText: 'Base rates' }).first();
    await page.locator('#weekday-rate').fill('4200');
    await ratesCard.getByRole('button', { name: 'Save', exact: true }).click();

    await expect(page.getByRole('heading', { name: 'Save pricing' })).toBeVisible();
    await expect(page.getByText('Apply updated base rates for')).toBeVisible();
    await page.getByRole('radio', { name: 'This month only' }).click();
    await page.getByRole('button', { name: 'Save', exact: true }).last().click();

    await expect(page.getByText('Pricing saved')).toBeVisible();
    await expect(page.getByText('₱4,200', { exact: true }).first()).toBeVisible();
  });

  test('warns before losing unsaved rate edits on browser back', async ({ page }) => {
    await installPricingMocks(page);
    // Enter through the dashboard link so the back button is an in-app (router) pop.
    await page.goto(`/org/${'sample-stays-ph'}/property/${'solea-mactan'}`);
    await page.getByRole('link', { name: 'Pricing & availability' }).click();
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    await page.locator('#weekday-rate').fill('4100');
    await page.goBack();

    await expect(page.getByRole('heading', { name: 'Save your changes?' })).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible();
  });
});

test.describe('@ci pricing channel sync', () => {
  test('opens the channel list and a channel detail with both directions', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    await page.getByRole('button', { name: 'Channel sync' }).click();
    await expect(page.getByRole('heading', { name: 'Channel sync' })).toBeVisible();

    // Connected Airbnb row shows get + send status.
    const airbnbRow = page.getByRole('button', { name: /^Airbnb/ });
    await expect(airbnbRow).toBeVisible();
    await airbnbRow.click();

    await expect(page.getByRole('heading', { name: 'Airbnb', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Get dates from Airbnb/ })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Send dates to Airbnb/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Copy Airbnb export link/ })).toBeVisible();
  });

  test('warns before closing with a pasted, unsaved link', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    await page.getByRole('button', { name: 'Channel sync' }).click();
    await page.getByRole('button', { name: /^Agoda/ }).click();
    await page.locator('#channel-url').fill('https://www.agoda.com/ical/demo.ics');
    await page.keyboard.press('Escape');

    await expect(page.getByRole('heading', { name: 'Discard your changes?' })).toBeVisible();
    await page.getByRole('button', { name: 'Keep editing' }).first().click();
    await expect(page.locator('#channel-url')).toHaveValue('https://www.agoda.com/ical/demo.ics');
  });
});

test.describe('@ci pricing smart pricing', () => {
  test('turns Smart Pricing on and shows the three controls', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    await page.getByRole('button', { name: 'Smart Pricing' }).click();
    const toggle = page.getByRole('switch', { name: 'Turn Smart Pricing on' });
    await expect(toggle).toBeVisible();
    await toggle.click();

    await expect(page.getByText('Strength', { exact: true })).toBeVisible();
    await expect(page.getByText('Price limits', { exact: true })).toBeVisible();
    await expect(page.getByText('When prices update', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Gentle/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Balanced/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /Bold/ })).toBeVisible();
  });
});

test.describe('@ci pricing permissions', () => {
  test('a read-only member gets no rate editing, no save and no date modal', async ({ page }) => {
    await installPricingMocks(page, { persona: 'read_only' });
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await openAnchorMonth(page);

    await expect(page.locator('#weekday-rate')).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Channel sync' })).toHaveCount(0);

    await dayCell(page, fx.selectStart).click();
    await expect(page.getByRole('heading', { name: 'Set nightly rate' })).toHaveCount(0);
  });
});

test.describe('@ci pricing mobile', () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test('calendar fits the phone and the date modal is a bottom sheet', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth
    );
    expect(overflow).toBeLessThanOrEqual(1);

    // Two-tap selection on touch: anchor then commit.
    await openAnchorMonth(page);
    await dayCell(page, fx.selectStart).click();
    await dayCell(page, fx.selectEnd).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    // Bottom sheet: the sheet is anchored to the bottom of the viewport.
    expect(box!.y + box!.height).toBeGreaterThanOrEqual(780);

    // Close the sheet before reading the page behind it.
    await page.keyboard.press('Escape');

    // Same legend on phone: the icons on the cells are always explained.
    await expect(page.getByRole('list', { name: 'Pricing legend' })).toBeVisible();

    // Away from the current month, one tap returns to today.
    const todayButton = page.getByRole('button', { name: 'Today' });
    if (await todayButton.isVisible().catch(() => false)) {
      await todayButton.click();
      const thisMonth = new Date().toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      });
      await expect(page.getByText(thisMonth, { exact: true }).first()).toBeVisible();
    }
  });

  test('month label shrinks to MMM yyyy on phone', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    const short = anchorMonthLabel(fx, true);
    await openAnchorMonth(page);
    await expect(page.getByText(short, { exact: true }).first()).toBeVisible();
    expect(MONTH_KEY).toMatch(/^\d{4}-\d{2}$/);
    expect(addMonths(fx.anchorMonth, 0).getTime()).toBe(fx.anchorMonth.getTime());
  });
});

test.describe('@ci pricing range summary', () => {
  test('mixed base rates are named and the range total is shown', async ({ page }) => {
    await installPricingMocks(page);
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await openAnchorMonth(page);

    await dragSelect(page, fx.mixedRangeStart, fx.mixedRangeEnd);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Set nightly rate' })).toBeVisible();

    // The two nights do not share a base rate, so the dialog says so before you flatten them.
    await expect(dialog.getByText(/Base rates differ:/)).toBeVisible();

    // Typing a rate shows what the whole range costs.
    await page.locator('#custom-nightly-price').fill('4500');
    await expect(dialog.getByText('Total ₱9,000')).toBeVisible();
  });
});

test.describe('@ci pricing permissions without rate editing', () => {
  test('a block-only member gets no rate controls and no save', async ({ page }) => {
    await installPricingMocks(page, {
      omitPermissions: ['pricing.rates:edit', 'pricing.smartPricing:edit'],
    });
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await openAnchorMonth(page);

    // The rates card is read-only and offers no Save.
    await expect(page.locator('#weekday-rate')).toBeDisabled();
    const ratesCard = page.locator('section').filter({ hasText: 'Base rates' }).first();
    await expect(ratesCard.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

    // Selecting nights opens a block-only dialog: no rate input, no Apply/Reset.
    await dragSelect(page, fx.selectStart, fx.selectEnd);
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Manage dates' })).toBeVisible();
    await expect(page.locator('#custom-nightly-price')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Block', exact: true })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Apply', exact: true })).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: 'Reset', exact: true })).toHaveCount(0);
  });
});

test.describe('@ci pricing leave prompt', () => {
  test('Save & leave asks for the base-rate scope instead of applying everything', async ({
    page,
  }) => {
    await installPricingMocks(page);
    await page.goto(`/org/sample-stays-ph/property/solea-mactan`);
    await page.getByRole('link', { name: 'Pricing & availability' }).click();
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });

    await page.locator('#weekday-rate').fill('4200');
    await page.goBack();

    await expect(page.getByRole('heading', { name: 'Save your changes?' })).toBeVisible();
    await page.getByRole('button', { name: 'Save & leave' }).click();

    // The scope dialog, not a silent "all future dates" write.
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Save pricing' })).toBeVisible();
    await expect(
      dialog.getByRole('radiogroup', { name: 'Apply updated base rates for' })
    ).toBeVisible();
    await expect(dialog.getByRole('radio', { name: 'All future dates' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    // Cancelling keeps the host on the page with the edit intact.
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible();
    await expect(page.locator('#weekday-rate')).toHaveValue('4200');
  });
});

test.describe('@ci pricing guards', () => {
  test('flags a weekend rate below the weekday rate', async ({ page }) => {
    await installPricingMocks(page, { weekendBelowWeekday: true });
    await page.goto(PRICING_PATH);
    await expect(page.getByRole('heading', { name: 'Pricing & availability' })).toBeVisible({
      timeout: 60_000,
    });
    await expect(page.getByText('Weekend rate is lower than the weekday rate.')).toBeVisible();
    await expect(page.getByText('-23%', { exact: true })).toBeVisible();
  });

  test('a failed load offers a retry that recovers', async ({ page }) => {
    const { state } = await installPricingMocks(page, { pricingError: true });
    await page.goto(PRICING_PATH);

    await expect(page.getByRole('alert')).toContainText('Could not load pricing', {
      timeout: 60_000,
    });
    state.pricingError = false;
    await page.getByRole('button', { name: 'Try again' }).click();
    await expect(page.getByText('Base rate', { exact: true })).toBeVisible({ timeout: 30_000 });
  });
});
