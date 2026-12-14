import { expect, test } from '@playwright/test';

import {
  capture,
  demoPause,
  openFirstMemberActions,
  openMemberActions,
  openTab,
  openTeam,
  signInAsSeedOwner,
} from './shared/teamTourHarness';

/**
 * Slow-motion walkthrough of the Team module at all three scopes: org, property, parking.
 *
 * @demo — needs a running local stack (`./dev.sh`) with the canonical seed, because it
 * signs in with `seed-owner@example.com` through the Supabase password grant. Never CI.
 *
 *   bun run test:e2e:team:tour:video
 *
 * Videos: `test-results/team-videos/<scenario>/video.webm`
 * Stills: `test-results/team-audit/<desktop|tablet|phone>/<step>.png`
 * Review write-up: `docs/workflow/in-progress/team-ux-review/`
 */

test.describe('team module tour @demo', () => {
  test.use({ viewport: { width: 1440, height: 960 } });

  test('01 org team overview, stats and tabs', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'org');
    await capture(page, 'org-01-overview');

    for (const tab of ['Invitations', 'Permissions', 'Members'] as const) {
      await openTab(page, tab);
      await capture(page, `org-02-tab-${tab.toLowerCase()}`);
    }
  });

  test('02 org team invite dialog and role picker', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'org');

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.6);
    await capture(page, 'org-03-invite-dialog');

    await page.getByRole('dialog').getByLabel('Email').fill('new.host@example.com');
    await demoPause(page, 0.8);
    await page.getByRole('dialog').getByRole('combobox', { name: /role/i }).click();
    await demoPause(page, 1.4);
    await capture(page, 'org-04-invite-role-picker');
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /cancel/i })
      .click();
    await demoPause(page, 1.2);
    await capture(page, 'org-05-unsaved-guard');
  });

  test('03 org permissions and custom role wizard', async ({ page }) => {
    test.setTimeout(240_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'org');
    await openTab(page, 'Permissions');
    await capture(page, 'org-06-permissions');

    const newRole = page.getByRole('button', { name: /new role/i }).first();
    if ((await newRole.count()) === 0) test.skip(true, 'Plan does not allow custom roles');
    await newRole.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.4);
    await capture(page, 'org-07-role-step-1');

    await page.getByLabel('Role name').fill('Ops Lead');
    await demoPause(page, 0.8);

    // Step order differs by scope (org adds Listing access), so walk until the
    // submit button appears instead of assuming fixed positions.
    for (let step = 2; step <= 5; step += 1) {
      const next = page.getByRole('button', { name: 'Next' });
      if ((await next.count()) === 0) break;
      await next.click();
      await demoPause(page, 1.4);
      await capture(page, `org-08-role-step-${step}`);
    }
    await demoPause(page, 1.2);
    await page.getByRole('button', { name: /^cancel$/i }).click();
    await demoPause(page, 1.2);
  });

  test('04 property team members, stats and filters', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'property');
    await capture(page, 'property-01-overview');

    await page.getByRole('textbox', { name: /search team members/i }).fill('demo');
    await demoPause(page, 1);
    await capture(page, 'property-02-search');
    await page.getByRole('textbox', { name: /search team members/i }).fill('');
    await demoPause(page, 0.6);

    await page.getByRole('combobox', { name: /filter by role/i }).click();
    await demoPause(page, 1.2);
    await capture(page, 'property-03-role-filter');
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);
  });

  test('05 property team member actions and dialogs', async ({ page }) => {
    test.setTimeout(240_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'property');

    // Org-inherited row: the only action is a jump to the org team. Repeated across
    // every org-managed row with the same accessible name (audit finding A11Y-2).
    await capture(page, 'property-04-org-managed-rows');
    await demoPause(page, 0.8);

    // Local member: full Manage menu.
    await openMemberActions(page, 'Demo Manager');
    await capture(page, 'property-05-local-member-actions');
    await page.getByRole('menuitem', { name: /host details/i }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.4);
    await capture(page, 'property-06-host-details-dialog');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /cancel/i })
      .click();
    await demoPause(page, 0.8);

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.4);
    await capture(page, 'property-07-invite-dialog');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /cancel/i })
      .click();
    await demoPause(page, 0.8);

    await openTab(page, 'Invitations');
    await capture(page, 'property-08-invitations');
    await openTab(page, 'Permissions');
    await capture(page, 'property-09-permissions');
  });

  test('06 property custom role wizard', async ({ page }) => {
    test.setTimeout(240_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'property');
    await openTab(page, 'Permissions');

    const newRole = page.getByRole('button', { name: /new role/i }).first();
    if ((await newRole.count()) === 0) test.skip(true, 'Plan does not allow custom roles');
    await newRole.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.2);
    await page.getByLabel('Role name').fill('Front desk');
    await demoPause(page, 0.6);
    for (let step = 2; step <= 4; step += 1) {
      const next = page.getByRole('button', { name: 'Next' });
      if ((await next.count()) === 0) break;
      await next.click();
      await demoPause(page, 1.4);
      await capture(page, `property-08-role-step-${step}`);
    }
    await demoPause(page, 1);
    await page.getByRole('button', { name: /^cancel$/i }).click();
    await demoPause(page, 1);
  });

  test('07 parking team overview and dialogs', async ({ page }) => {
    test.setTimeout(240_000);
    await signInAsSeedOwner(page);
    await openTeam(page, 'parking');
    await capture(page, 'parking-01-overview');

    for (const tab of ['Invitations', 'Permissions', 'Members'] as const) {
      await openTab(page, tab);
      await capture(page, `parking-02-tab-${tab.toLowerCase()}`);
    }

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.4);
    await capture(page, 'parking-03-invite-dialog');
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /cancel/i })
      .click();
    await demoPause(page, 0.8);
  });

  test('08 property team phone layout (375)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAsSeedOwner(page);
    await openTeam(page, 'property');
    await capture(page, 'property-phone-01-overview');

    await page.mouse.wheel(0, 700);
    await demoPause(page, 1);
    await capture(page, 'property-phone-02-members');

    await openFirstMemberActions(page);
    await capture(page, 'property-phone-03-member-sheet');
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);

    await openTab(page, 'Permissions');
    await capture(page, 'property-phone-04-permissions');

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await demoPause(page, 1.4);
    await capture(page, 'property-phone-05-invite-sheet');
  });

  test('09 property team tablet layout (768)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 768, height: 1024 });
    await signInAsSeedOwner(page);
    await openTeam(page, 'property');
    await capture(page, 'property-tablet-01-overview');
    await openTab(page, 'Permissions');
    await capture(page, 'property-tablet-02-permissions');
  });

  test('10 org team phone layout (375)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAsSeedOwner(page);
    await openTeam(page, 'org');
    await capture(page, 'org-phone-01-overview');
    await openTab(page, 'Permissions');
    await capture(page, 'org-phone-02-permissions');
  });

  test('11 parking team phone layout (375)', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 375, height: 812 });
    await signInAsSeedOwner(page);
    await openTeam(page, 'parking');
    await capture(page, 'parking-phone-01-overview');
  });
});
