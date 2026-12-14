import { expect, test } from '@playwright/test';

import {
  gallerySection,
  installPublicPagesMocks,
  openPublicPageEditor,
  openPublicPages,
  pageCard,
  PROPERTY_EDITOR_PATH,
  PUBLIC_PAGES_PATH,
} from './shared/publicPagesHarness';

/**
 * Public Pages gallery + page editor contract.
 *
 * Covers the three gallery sections, the Copy links menu, both copy pickers, the free-tier
 * editor badge and the Property editor's Sections panel. Guest pages themselves are covered
 * by their own module specs; here they are stubbed (see the harness).
 */
test.describe('@ci public pages', () => {
  test.use({ permissions: ['clipboard-read', 'clipboard-write'] });

  test('gallery groups every guest link into design, share and booking', async ({ page }) => {
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await expect(gallerySection(page, 'Design your pages')).toBeVisible();
    await expect(gallerySection(page, 'Share links')).toBeVisible();
    await expect(gallerySection(page, 'Booking links')).toBeVisible();

    for (const label of ['Showcase', 'Stay Guide', 'Property']) {
      await expect(pageCard(page, label)).toBeVisible();
    }
    for (const label of ['Calendar', 'Form', 'Find parking']) {
      await expect(pageCard(page, label)).toBeVisible();
    }
    for (const label of ['Messages', 'SD Refund', 'Guest Review']) {
      await expect(pageCard(page, label)).toBeVisible();
    }

    // Only the editable pages expose Edit.
    await expect(pageCard(page, 'Showcase').getByRole('link', { name: 'Edit' })).toBeVisible();
    await expect(
      pageCard(page, 'Calendar').getByRole('button', { name: 'Copy link' })
    ).toBeVisible();
  });

  test('copy links menu lists shareable pages by group and leaves Stay Guide out', async ({
    page,
  }) => {
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await page.getByRole('button', { name: 'Copy links' }).first().click();
    const menu = page.getByRole('menu');
    await expect(menu).toBeVisible();

    for (const label of ['Design', 'Share', 'Booking']) {
      await expect(menu.getByText(label, { exact: true })).toBeVisible();
    }
    for (const label of [
      'Showcase',
      'Property',
      'Calendar',
      'Form',
      'Find parking',
      'Messages',
      'SD Refund',
      'Guest Review',
    ]) {
      await expect(menu.getByRole('menuitem', { name: label })).toBeVisible();
    }
    await expect(menu.getByRole('menuitem', { name: 'Stay Guide' })).toHaveCount(0);
  });

  test('calendar copy asks for stay dates and copies the range once picked', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await pageCard(page, 'Calendar').getByRole('button', { name: 'Copy link' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Copy calendar link' })).toBeVisible();

    // A calendar link works without dates, so the primary stays live and says what it does.
    const copyWithoutDates = dialog.getByRole('button', { name: 'Copy without dates' });
    await expect(copyWithoutDates).toBeEnabled();

    await dialog.getByRole('button', { name: /November 26th, 2026/ }).click();
    await dialog.getByRole('button', { name: /November 28th, 2026/ }).click();
    const copyButton = dialog.getByRole('button', { name: 'Copy link', exact: true });
    await expect(copyButton).toBeEnabled();

    await copyButton.click();
    await expect(page.getByText('Calendar link copied')).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  test('calendar copy can skip dates', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-11-24T10:00:00+08:00'));
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await pageCard(page, 'Calendar').getByRole('button', { name: 'Copy link' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Copy without dates' }).click();
    await expect(page.getByText('Calendar link copied')).toBeVisible();
  });

  test('SD refund picker lists only stays that can still receive the link', async ({ page }) => {
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    await pageCard(page, 'SD Refund').getByRole('button', { name: 'Copy link' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Copy SD refund link' })).toBeVisible();

    await expect(dialog.getByText('Maria Santos')).toBeVisible();
    await expect(dialog.getByText('Daniel Reyes')).toBeVisible();
    await expect(dialog.getByText('Settled Guest')).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Copy SD refund link for Maria Santos' }).click();
    await expect(page.getByText('SD refund link copied')).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  test('SD refund picker explains when no stay is eligible', async ({ page }) => {
    await installPublicPagesMocks(page, { bookings: [] });
    await openPublicPages(page);

    await pageCard(page, 'SD Refund').getByRole('button', { name: 'Copy link' }).click();
    await expect(
      page.getByRole('dialog').getByText('No stays are ready for this link yet.')
    ).toBeVisible();
  });

  test('property editor opens the sections panel and autosaves on a paid plan', async ({
    page,
  }) => {
    await installPublicPagesMocks(page);
    await openPublicPageEditor(page, PROPERTY_EDITOR_PATH, 'Property');

    await expect(page.getByRole('button', { name: 'Sections', exact: true })).toBeVisible();
    for (const name of ['Amenities', 'Location', 'House rules', 'Reviews']) {
      await expect(page.getByRole('switch', { name })).toBeVisible();
    }
    // Autosave plans never render a manual Save button.
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);
  });

  test('free plan shows the upgrade badge in the editor instead of autosave', async ({ page }) => {
    await installPublicPagesMocks(page, { freePlan: true });
    await openPublicPageEditor(page, PROPERTY_EDITOR_PATH, 'Property');
    await expect(page.locator('[data-tier-badge]').first()).toBeVisible();
  });

  test('every registered page exposes an open link', async ({ page }) => {
    await installPublicPagesMocks(page);
    await openPublicPages(page);

    // Design cards use icon-only controls, so their link is labelled with the page name.
    for (const label of ['Showcase', 'Stay Guide', 'Property']) {
      const link = page.getByRole('link', { name: `Open ${label}`, exact: true });
      await expect(link).toHaveCount(1);
      await expect(link).toHaveAttribute('href', /.+/);
    }

    // Share and booking cards use a labelled "Open page" button.
    const openPage = page.getByRole('link', { name: 'Open page', exact: true });
    await expect(openPage).toHaveCount(6);
  });

  /**
   * Regression for F-01: at 1024px the sidebar leaves a 744px main column. The grid used to
   * go to three columns at `lg`, dropping each card to 216px, and the two `flex-1` action
   * buttons could not shrink, so their labels painted outside the card. The grid now waits
   * for `xl`, and the labels truncate as a second guard.
   */
  test('share card actions stay inside the card at 1024px', async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await installPublicPagesMocks(page);
    await page.goto(PUBLIC_PAGES_PATH);
    await expect(page.getByRole('heading', { name: 'Public Pages', exact: true })).toBeVisible({
      timeout: 30_000,
    });

    const card = pageCard(page, 'Calendar');
    const cardBox = await card.boundingBox();
    expect(cardBox!.width).toBeGreaterThan(300);

    for (const name of ['Copy link', 'Open page']) {
      const control = card.getByRole('button', { name }).or(card.getByRole('link', { name })).first();
      const textRight = await control.evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        return range.getBoundingClientRect().right;
      });
      expect(textRight, `${name} stays inside the card`).toBeLessThanOrEqual(
        cardBox!.x + cardBox!.width + 0.5
      );
    }
  });

  /** Regression for F-02: the editor title used to collapse to 0px at 390. */
  test('editor header keeps the page title and actions on a phone', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await installPublicPagesMocks(page);
    await page.goto(PROPERTY_EDITOR_PATH);

    const title = page.getByRole('heading', { name: 'Edit - Property', exact: true });
    await expect(title).toBeVisible({ timeout: 30_000 });
    const width = await title.evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(60);

    await expect(page.getByRole('button', { name: 'Page links' })).toBeVisible();
    const docWidth = await page.evaluate(() => document.documentElement.clientWidth);
    const overflow = await page.evaluate(() => {
      const header = document.querySelector('h2')?.closest('header');
      if (!header) return 0;
      return [...header.querySelectorAll('*')].reduce(
        (max, el) => Math.max(max, el.getBoundingClientRect().right),
        0
      );
    });
    expect(overflow).toBeLessThanOrEqual(docWidth + 0.5);
  });
});
