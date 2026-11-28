import { expect, test } from '@playwright/test';

import { demoPause, openTab, openTeam, signInAsSeedOwner } from './shared/teamTourHarness';

/**
 * Before/after evidence for the Team UX fixes. Runs against the real local stack so role
 * labels resolve from seeded permissions, and writes into `TEAM_SHOT_DIR` so the same spec
 * can be run once on the base commit and once on the fixed commit.
 *
 *   TEAM_SHOT_DIR=test-results/team-fixes/after bun run test:e2e:team:shots
 *
 * @demo — needs `./dev.sh` and the canonical seed. Never CI.
 */

const OUT = process.env.TEAM_SHOT_DIR ?? 'test-results/team-fixes/current';
const WIDTHS = [
  { label: '1440', width: 1440, height: 960 },
  { label: '1024', width: 1024, height: 900 },
  { label: '768', width: 768, height: 1024 },
  { label: '375', width: 375, height: 812 },
];

async function shot(page: import('@playwright/test').Page, name: string, fullPage = true) {
  await demoPause(page, 0.4);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage, animations: 'disabled' });
}

test('team module surfaces @demo', async ({ page }) => {
  test.setTimeout(600_000);
  await signInAsSeedOwner(page);

  // ---- Property team: members, permissions, invite, wizard ----
  for (const vp of WIDTHS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });

    await openTeam(page, 'property');
    await shot(page, `property-members-${vp.label}`);

    await openTab(page, 'Permissions');
    // The admin shell scrolls an inner container, so `fullPage` cannot reach the matrix.
    const matrix = page.getByText('Role permissions').first();
    if ((await matrix.count()) > 0) {
      await matrix.evaluate((el) => el.scrollIntoView({ block: 'start' }));
      await demoPause(page, 0.5);
      await shot(page, `property-permissions-matrix-${vp.label}`, false);
      await page
        .getByText('Roles', { exact: true })
        .first()
        .evaluate((el) => el.scrollIntoView({ block: 'start' }))
        .catch(() => {});
      await demoPause(page, 0.3);
    }
    await shot(page, `property-permissions-${vp.label}`);
  }

  // Dialog and wizard only where they differ meaningfully.
  for (const vp of [WIDTHS[0], WIDTHS[3]]) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openTeam(page, 'property');

    await page.getByRole('button', { name: /invite member/i }).first().click();
    const invite = page.getByRole('dialog');
    await expect(invite).toBeVisible();
    await invite.getByLabel(/email/i).fill('new.host@example.com');
    // Deliberately still focused: this is the "typing, not yet blurred" state.
    await shot(page, `property-invite-typing-${vp.label}`);
    await invite.getByLabel(/email/i).blur();
    await shot(page, `property-invite-blurred-${vp.label}`);
    await page.keyboard.press('Escape');
    await demoPause(page, 0.6);
    // Discard the draft so the next capture starts clean.
    const discard = page.getByRole('button', { name: /discard/i });
    if (await discard.count()) await discard.first().click();
    await demoPause(page, 0.6);

    await openTab(page, 'Permissions');
    const newRole = page.getByRole('button', { name: /new role/i }).first();
    if ((await newRole.count()) > 0) {
      await newRole.click();
      const wizard = page.getByRole('dialog');
      await expect(wizard).toBeVisible();
      await wizard.getByLabel(/role name/i).fill('Front desk');
      await shot(page, `property-role-step1-${vp.label}`);
      await wizard.getByRole('button', { name: 'Next' }).click();
      await demoPause(page, 0.8);
      await shot(page, `property-role-step2-${vp.label}`);
      await page.keyboard.press('Escape');
      await demoPause(page, 0.5);
      const discard2 = page.getByRole('button', { name: /discard/i });
      if (await discard2.count()) await discard2.first().click();
      await demoPause(page, 0.5);
    }
  }

  // Member actions: an org-inherited row and a local row.
  await page.setViewportSize({ width: 1440, height: 960 });
  await openTeam(page, 'property');
  const localManage = page.getByRole('button', { name: 'Manage Demo Manager' });
  if ((await localManage.count()) > 0) {
    await localManage.click();
    await demoPause(page, 0.8);
    await shot(page, 'property-member-actions-desktop', false);
    await page.keyboard.press('Escape');
    await demoPause(page, 0.4);
  }

  // ---- Org team: stats, members, invite ----
  for (const vp of WIDTHS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await openTeam(page, 'org');
    await shot(page, `org-members-${vp.label}`);
  }

  await page.setViewportSize({ width: 1440, height: 960 });
  await openTeam(page, 'org');
  await page.getByRole('button', { name: /invite member/i }).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await shot(page, 'org-invite-desktop', false);
  // Valid contact details with no listing picked: the only remaining blocker.
  const orgInvite = page.getByRole('dialog');
  await orgInvite.getByLabel(/email/i).fill('new.host@gmail.com');
  await orgInvite.getByLabel(/phone/i).fill('0917 123 4567');
  await demoPause(page, 0.5);
  await shot(page, 'org-invite-blocked-desktop', false);
});
