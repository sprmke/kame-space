import path from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { installPropertyTeamRbacMocks } from '../../team/shared/propertyTeamRbacHarness';

import {
  demoPause,
  dismissConsent,
  installPublicPagesMocks,
  openPublicPages,
  PROPERTY_EDITOR_PATH,
  SHOWCASE_EDITOR_PATH,
  STAY_GUIDE_EDITOR_PATH,
} from './shared/publicPagesHarness';

/**
 * Screenshot capture for the Public Pages UX review (before/after evidence).
 *
 * The same spec runs against two servers so the pairs are matched:
 *
 *   PLAYWRIGHT_PORT=5192 PP_CAPTURE_DIR=.../before \
 *     bunx playwright test ui/e2e/features/dashboard/public-pages/publicPagesUxReview.spec.ts
 *
 * `@demo` — headed-capture helper, never CI.
 */
const DIR = process.env.PP_CAPTURE_DIR ?? 'test-results/public-pages-ux';

function shot(page: Page, name: string) {
  return page.screenshot({ path: path.join(DIR, `${name}.png`) });
}

/** Settle on layout instead of a fixed sleep; the pause only runs when recording. */
async function settle(page: Page, multiplier = 1) {
  await page.waitForLoadState('load');
  await demoPause(page, multiplier);
}

const VIEWPORTS = [
  { name: '1440', width: 1440, height: 960 },
  { name: '1024', width: 1024, height: 800 },
  { name: '768', width: 768, height: 1024 },
  { name: '390', width: 390, height: 844 },
  { name: '375', width: 375, height: 812 },
] as const;

test.describe('public pages ux capture @demo', () => {
  test.describe.configure({ mode: 'serial' });

  for (const viewport of VIEWPORTS) {
    test(`gallery ${viewport.name}`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await installPublicPagesMocks(page);
      await openPublicPages(page);
      // Let the stubbed previews settle so the pair shows the same state.
      await settle(page, 0.8);
      await shot(page, `gallery-${viewport.name}`);
    });
  }

  test('copy menu and pickers', async ({ page }) => {
    test.setTimeout(180_000);
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
    await page.setViewportSize({ width: 1440, height: 960 });
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await page.getByRole('button', { name: 'Copy links' }).first().click();
    await expect(page.getByRole('menu')).toBeVisible();
    await shot(page, 'copy-menu-1440');
    await page.keyboard.press('Escape');

    await page
      .locator('article', { hasText: 'Calendar' })
      .first()
      .getByRole('button', { name: 'Copy link' })
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await shot(page, 'dates-dialog-1440');
    await page.keyboard.press('Escape');

    await page
      .locator('article', { hasText: 'SD Refund' })
      .first()
      .getByRole('button', { name: 'Copy link' })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await settle(page, 0.6);
    await shot(page, 'booking-picker-1440');
  });

  test('copy sheet and dates sheet at 390', async ({ page }) => {
    test.setTimeout(180_000);
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
    await page.setViewportSize({ width: 390, height: 844 });
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await page.getByRole('button', { name: 'Copy links' }).first().click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await settle(page, 0.7);
    await shot(page, 'copy-sheet-390');
    await page.keyboard.press('Escape');

    await page
      .locator('article', { hasText: 'Calendar' })
      .first()
      .getByRole('button', { name: 'Copy link' })
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await settle(page, 0.7);
    await shot(page, 'dates-sheet-390');
  });

  for (const editor of [
    { path: PROPERTY_EDITOR_PATH, slug: 'property' },
    { path: STAY_GUIDE_EDITOR_PATH, slug: 'stay-guide' },
    { path: SHOWCASE_EDITOR_PATH, slug: 'showcase' },
  ]) {
    test(`editor ${editor.slug} 1440`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 1440, height: 960 });
      await installPublicPagesMocks(page);
      await page.goto(editor.path);
      await expect(page.getByRole('heading', { name: /^Edit - / }).first()).toBeVisible({
        timeout: 30_000,
      });
      await dismissConsent(page);
      await settle(page, 0.8);
      await shot(page, `editor-${editor.slug}-1440`);
    });
  }

  for (const editor of [
    { path: PROPERTY_EDITOR_PATH, slug: 'property' },
    { path: STAY_GUIDE_EDITOR_PATH, slug: 'stay-guide' },
  ]) {
    test(`editor ${editor.slug} 390`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await installPublicPagesMocks(page);
      await page.goto(editor.path);
      // `attached`, not `visible`: on the pre-fix build the title collapsed to 0px, and the
      // capture must still show that state instead of failing the run.
      await page
        .getByRole('heading', { name: /^Edit - / })
        .first()
        .waitFor({ state: 'attached', timeout: 30_000 });
      await dismissConsent(page);
      await settle(page, 1);
      await shot(page, `editor-${editor.slug}-390`);

      // Not fatal: the pre-fix build sometimes cannot reach the dock button at all.
      const editContent = page.getByRole('button', { name: 'Edit content' }).first();
      if (await editContent.isVisible().catch(() => false)) {
        await editContent.click({ timeout: 5_000 }).catch(() => {});
        if (
          await page
            .getByRole('heading', { name: 'Edit content' })
            .isVisible()
            .catch(() => false)
        ) {
          await shot(page, `editor-${editor.slug}-390-sheet`);
        }
      }
    });
  }
});

/**
 * Guest pages linked from the module. Only the endpoints those pages need are stubbed; the
 * point of these captures is the empty/fallback state, not the content.
 */
test.describe('public pages guest states @demo', () => {
  const PROPERTY_SLUG = 'solea-mactan';

  const parkingItem = {
    id: 'parking-1',
    slug: 'solea-mactan-level-2-slot-27',
    name: 'Azure North Residences, Parking slot',
    parkingType: 'inside_tower',
    tower: 'Tower 1',
    level: 'Level 2',
    slotLabel: 'Slot 27',
    ratePerNight: 300,
    features: ['CCTV', '24/7 security'],
    // Deliberately unreachable: proves the card's fallback, not a missing URL.
    coverImage: 'https://cdn.example.invalid/parking-1.jpg',
    residenceName: 'Azure North Residences',
    city: 'Other',
    developmentSlug: 'solea-mactan',
    developmentName: 'Azure North Residences',
  };

  async function installGuestMocks(page: Page) {
    // No gallery preview stub here: it would intercept the guest page itself.
    await installPropertyTeamRbacMocks(page, 'full_access');
    await page.route('**/functions/v1/list-public-place-groups**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          success: true,
          groups: [
            {
              place: 'Other',
              locationSlug: 'other',
              title: 'Parking in Other',
              total: 1,
              preview: [parkingItem],
            },
          ],
          total: 1,
          groupTotal: 1,
          groupOffset: 0,
          groupLimit: 6,
          previewSize: 8,
        }),
      })
    );
    await page.route('**/functions/v1/list-public-parkings**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'access-control-allow-origin': '*' },
        body: JSON.stringify({
          success: true,
          data: [parkingItem],
          total: 1,
          page: 1,
          pageSize: 24,
          facets: { locations: [], towers: [], price: { min: 0, max: 0 } },
        }),
      })
    );
  }

  test('parkings card without a working photo', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await installGuestMocks(page);
    await page.goto('/parkings');
    await settle(page, 1.5);
    await dismissConsent(page);
    await shot(page, 'guest-parkings-390');
  });

  test('guest review without a booking link', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await installGuestMocks(page);
    await page.goto(`/properties/${PROPERTY_SLUG}/guest-review`);
    await settle(page, 1);
    await dismissConsent(page);
    await shot(page, 'guest-review-390');
  });

  test('anonymous stay guide preview', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 390, height: 844 });
    await installGuestMocks(page);
    await page.goto(
      `/properties/${PROPERTY_SLUG}/stay-guide?preview=1&property_id=property-team-e2e-001`
    );
    await settle(page, 1.2);
    await dismissConsent(page);
    await shot(page, 'guest-stay-guide-390');
  });
});
