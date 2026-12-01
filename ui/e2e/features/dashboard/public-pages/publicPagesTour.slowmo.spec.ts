import { expect, test } from '@playwright/test';

import {
  demoPause,
  dismissConsent,
  installPublicPagesMocks,
  openPublicPageEditor,
  openPublicPages,
  pageCard,
  PROPERTY_EDITOR_PATH,
  SHOWCASE_EDITOR_PATH,
  STAY_GUIDE_EDITOR_PATH,
} from './shared/publicPagesHarness';

/**
 * Slow-motion walkthrough of the Public Pages module: the guest-link gallery, both copy
 * pickers, and the three page editors. @demo — headed, never CI.
 *
 * One scenario per flow so each recorded video stands on its own:
 *
 *   bun run test:e2e:public-pages:tour
 *   bun run test:e2e:public-pages:tour:video
 *
 * Videos land in `test-results/playwright/<scenario>/video.webm`.
 */

test.describe('public pages tour @demo', () => {
  // A wrong selector must fail loudly instead of waiting out the whole test budget.
  test.use({
    viewport: { width: 1440, height: 960 },
    actionTimeout: 8_000,
    permissions: ['clipboard-read', 'clipboard-write'],
  });

  test('01 gallery, copy menu and both copy pickers', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await openPublicPages(page);
    await demoPause(page, 1.6);

    for (const section of ['Design your pages', 'Share links', 'Booking links']) {
      await page.getByRole('region', { name: section }).scrollIntoViewIfNeeded();
      await demoPause(page, 1);
    }
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' }));
    await demoPause(page, 1.4);

    // Card affordances: Edit on the design cards, Copy / Open on the link cards.
    for (const label of ['Showcase', 'Stay Guide', 'Property']) {
      const card = pageCard(page, label);
      await card.hover();
      await demoPause(page, 0.7);
      await expect(card.getByRole('link', { name: 'Edit' })).toBeVisible();
    }
    const shareCard = pageCard(page, 'Calendar');
    await shareCard.scrollIntoViewIfNeeded();
    await shareCard.hover();
    await demoPause(page, 0.9);

    // Header Copy links menu — one place for every guest-shareable URL.
    await page.getByRole('button', { name: 'Copy links' }).first().click();
    await demoPause(page, 1.2);
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();
    for (const label of ['Design', 'Share', 'Booking']) {
      await menu.getByText(label, { exact: true }).hover();
      await demoPause(page, 0.4);
    }
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);

    // Calendar: optional stay dates, then copy.
    await shareCard.getByRole('button', { name: 'Copy link' }).click();
    const datesDialog = page.getByRole('dialog');
    await expect(datesDialog.getByRole('heading', { name: 'Copy calendar link' })).toBeVisible();
    await demoPause(page, 1.2);
    // With no range picked the primary says what it will do, instead of sitting disabled.
    await expect(datesDialog.getByRole('button', { name: 'Copy without dates' })).toBeEnabled();
    await demoPause(page, 0.6);
    // Only today onward is selectable, so move to next month and pick two open days there.
    await datesDialog.getByRole('button', { name: /next month/i }).click();
    await demoPause(page, 0.9);
    const nextMonth = new Date();
    nextMonth.setDate(1);
    nextMonth.setMonth(nextMonth.getMonth() + 1);
    const monthLabel = nextMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
    const dayName = (day: number) =>
      new RegExp(`${monthLabel.split(' ')[0]} ${day}(st|nd|rd|th), ${monthLabel.split(' ')[1]}`);
    await datesDialog.getByRole('button', { name: dayName(10) }).click();
    await demoPause(page, 0.5);
    await datesDialog.getByRole('button', { name: dayName(12) }).click();
    await demoPause(page, 1);
    await expect(datesDialog.getByRole('button', { name: 'Copy link', exact: true })).toBeEnabled();
    await demoPause(page, 0.5);
    await datesDialog.getByRole('button', { name: 'Copy link', exact: true }).click();
    await expect(page.getByText('Calendar link copied')).toBeVisible();
    await demoPause(page, 1.2);

    // SD refund: pick an eligible stay.
    const refundCard = pageCard(page, 'SD Refund');
    await refundCard.scrollIntoViewIfNeeded();
    await refundCard.getByRole('button', { name: 'Copy link' }).click();
    const refundDialog = page.getByRole('dialog');
    await expect(refundDialog.getByRole('heading', { name: 'Copy SD refund link' })).toBeVisible();
    await demoPause(page, 1.4);
    await expect(refundDialog.getByText('Maria Santos')).toBeVisible();
    await refundDialog
      .getByRole('button', { name: 'Copy SD refund link for Maria Santos' })
      .click();
    await expect(page.getByText('SD refund link copied')).toBeVisible();
    await demoPause(page, 1);
  });

  test('02 property editor: sections, gallery, brand color', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await openPublicPageEditor(page, PROPERTY_EDITOR_PATH, 'Property');
    await demoPause(page, 1.8);

    // Sections panel is open by default.
    const amenities = page.getByRole('switch', { name: 'Amenities' });
    await amenities.scrollIntoViewIfNeeded();
    await demoPause(page, 0.8);
    expect(await amenities.getAttribute('aria-checked')).toBe('true');
    await amenities.click();
    await demoPause(page, 1);
    await amenities.click();
    await demoPause(page, 0.8);

    // Gallery, brand color, description.
    const gallery = page.getByRole('button', { name: 'Gallery', exact: true });
    await gallery.click();
    await demoPause(page, 1.2);
    await page.getByRole('button', { name: 'Brand color', exact: true }).click();
    await demoPause(page, 1.2);
    await page.getByRole('button', { name: 'Description', exact: true }).click();
    await demoPause(page, 1.2);

    // Preview viewport toggle.
    const previewRegion = page.getByRole('group', { name: 'Preview viewport' });
    if (await previewRegion.isVisible().catch(() => false)) {
      await previewRegion.getByRole('button').last().click();
      await demoPause(page, 1.4);
      await previewRegion.getByRole('button').first().click();
      await demoPause(page, 1);
    }

    // Copy / open the guest page from the editor header.
    await page
      .getByRole('group', { name: 'Guest page links' })
      .getByRole('button', { name: 'Copy link' })
      .click();
    await expect(page.getByText('Property link copied')).toBeVisible();
    await demoPause(page, 1.2);
  });

  test('03 stay guide editor: template, sections and style', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await openPublicPageEditor(page, STAY_GUIDE_EDITOR_PATH, 'Stay Guide');
    await demoPause(page, 1.8);

    const templateSection = page.getByRole('button', { name: 'Template', exact: true });
    await expect(templateSection).toBeVisible();
    await demoPause(page, 1);

    // Walk the template thumbnails.
    const stayTemplates = page.getByRole('radiogroup', { name: 'Stay Guide template' });
    for (const template of ['Monolith', 'Editorial', 'Aurora']) {
      await stayTemplates.getByRole('radio', { name: new RegExp(template) }).hover();
      await demoPause(page, 0.7);
    }
    await stayTemplates.getByRole('radio', { name: /Monolith/ }).click();
    await demoPause(page, 1.4);
    await stayTemplates.getByRole('radio', { name: /Aurora/ }).click();
    await demoPause(page, 1.4);

    for (const section of ['Sections', 'Style', 'Section details']) {
      await page.getByRole('button', { name: section, exact: true }).click();
      await demoPause(page, 1.4);
    }
  });

  test('04 showcase editor: template picker and live preview', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await openPublicPageEditor(page, SHOWCASE_EDITOR_PATH, 'Showcase');
    await demoPause(page, 1.8);

    const showcaseTemplates = page.getByRole('radiogroup', { name: 'Showcase template' });
    for (const template of ['Verso', 'Atlas', 'Haven', 'Aurora']) {
      const thumb = showcaseTemplates.getByRole('radio', { name: new RegExp(template) });
      await thumb.scrollIntoViewIfNeeded();
      await thumb.hover();
      await demoPause(page, 0.7);
    }
    await showcaseTemplates.getByRole('radio', { name: /Atlas/ }).click();
    await demoPause(page, 1.6);
    await showcaseTemplates.getByRole('radio', { name: /Aurora/ }).click();
    await demoPause(page, 1.4);
  });
});

test.describe('public pages tour (phone) @demo', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    actionTimeout: 8_000,
    hasTouch: true,
    permissions: ['clipboard-read', 'clipboard-write'],
  });

  test('05 phone gallery, copy sheet and dates sheet', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await openPublicPages(page);
    await demoPause(page, 1.6);

    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < height; y += 320) {
      await page.mouse.wheel(0, 320);
      await demoPause(page, 0.25);
    }
    await demoPause(page, 0.8);
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await demoPause(page, 1);

    await page.getByRole('button', { name: 'Copy links' }).first().click();
    const sheet = page.getByRole('dialog');
    await expect(sheet.getByText('Design', { exact: true })).toBeVisible();
    await demoPause(page, 1.6);
    await sheet.getByText('Booking', { exact: true }).scrollIntoViewIfNeeded();
    await demoPause(page, 1);
    await page.keyboard.press('Escape');
    await demoPause(page, 0.8);

    const calendarCard = pageCard(page, 'Calendar');
    await calendarCard.scrollIntoViewIfNeeded();
    await demoPause(page, 0.8);
    await calendarCard.getByRole('button', { name: 'Copy link' }).click();
    await expect(page.getByRole('heading', { name: 'Copy calendar link' })).toBeVisible();
    await demoPause(page, 1.8);
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);
  });

  test('06 phone property editor and Edit content sheet', async ({ page }) => {
    test.setTimeout(300_000);
    await installPublicPagesMocks(page);
    await page.goto(PROPERTY_EDITOR_PATH);
    await expect(page.getByRole('button', { name: 'Back to Public Pages' })).toBeVisible({
      timeout: 30_000,
    });
    await dismissConsent(page);
    await demoPause(page, 1.8);

    // The canvas fills the column; controls live behind the dock button.
    await page.getByRole('button', { name: 'Edit content' }).first().click();
    await expect(page.getByRole('heading', { name: 'Edit content' })).toBeVisible();
    await demoPause(page, 1.8);

    const sheet = page.getByRole('dialog');
    await sheet.getByText('Sections', { exact: true }).scrollIntoViewIfNeeded();
    await demoPause(page, 1);
    await sheet.getByRole('switch', { name: 'Reviews' }).scrollIntoViewIfNeeded();
    await demoPause(page, 0.8);
    await sheet.getByRole('switch', { name: 'Reviews' }).click();
    await demoPause(page, 1.2);
    await sheet.getByRole('switch', { name: 'Reviews' }).click();
    await demoPause(page, 0.8);
  });
});
