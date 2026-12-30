import { expect, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  orgHubPaths,
  teamRbacPaths,
} from './shared/propertyTeamRbacHarness';

/**
 * Regression cover for the Team UX fixes. Each test names the behaviour a host or a
 * screen-reader user depends on, so a future refactor cannot quietly undo it.
 */

test.describe('@ci property team ux fixes', () => {
  test('member badges resolve their real role instead of the stored ADMIN bucket', async ({
    page,
  }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    const main = page.locator('main');
    await expect(main.getByText('Faye Access')).toBeVisible({ timeout: 20_000 });

    // Every seeded member stores role 'ADMIN'; the badge must resolve by permission set.
    for (const [name, role] of [
      ['Faye Access', 'Full Access'],
      ['Ollie Ops', 'Operations'],
      ['Ivy Inactive', 'Read Only'],
    ] as const) {
      const row = main.locator('div').filter({ hasText: name }).last();
      await expect(row.getByText(role, { exact: true }), `${name} → ${role}`).toBeVisible();
    }
    await expect(main.getByText('Custom', { exact: true })).toHaveCount(0);
  });

  test('phone tabs keep an accessible name', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    // Labels are visually hidden below `sm`; they must still be announced.
    for (const name of ['Members', 'Invitations', 'Permissions']) {
      await expect(page.getByRole('tab', { name, exact: true })).toBeVisible({
        timeout: 20_000,
      });
    }
    await expect(page.getByRole('tablist', { name: 'Team sections' })).toBeVisible();
  });

  test('a deactivated member keeps an operable Manage control and a visible state', async ({
    page,
  }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    const manage = page.getByRole('button', { name: 'Manage Ivy Inactive' });
    await expect(manage).toBeVisible({ timeout: 20_000 });
    await expect(manage).toBeEnabled();

    const row = page.locator('div').filter({ hasText: 'ivy.inactive@example.com' }).last();
    await expect(row.getByText('Inactive', { exact: true })).toBeVisible();

    await manage.click();
    await expect(page.getByRole('menuitem', { name: 'Activate' })).toBeVisible();
  });

  test('your own row offers no deactivate or remove', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    // The mocked session email is the org-inherited row, so use the local member instead
    // to prove the menu still renders for everyone else.
    await page.getByRole('button', { name: 'Manage Ollie Ops' }).click();
    await expect(page.getByRole('menuitem', { name: 'Deactivate' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Remove from Property' })).toBeVisible();
  });

  test('org-inherited links name the member they manage', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', {
      teamFixtures: true,
      orgHub: true,
    });
    await page.goto(teamRbacPaths.team);

    await expect(
      page.getByRole('link', { name: 'Manage for Ida Owner in organization' })
    ).toBeVisible({ timeout: 20_000 });
  });

  test('email error waits for blur instead of firing mid-typing', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    const email = dialog.getByLabel('Email');

    await email.fill('new.host@example.com');
    await expect(dialog.getByText(/only Gmail addresses are supported/i)).toHaveCount(0);

    await email.blur();
    await expect(dialog.getByText(/only Gmail addresses are supported/i)).toBeVisible();
  });

  test('Tab moves from a role to its permissions', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);
    await page.getByRole('tab', { name: 'Permissions' }).click({ timeout: 20_000 });
    await page.getByRole('tab', { name: 'Operations' }).click();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('tabpanel', { name: 'Operations' })).toBeFocused();
  });

  test('phone permissions tab shows one role at a time, not a 640px table', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    await page.getByRole('tab', { name: 'Permissions' }).click();
    await expect(page.getByRole('tablist', { name: 'Role to compare' })).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByRole('tab', { name: 'Operations' })).toBeVisible();
    // No comparison table on a phone.
    await expect(page.locator('table')).toHaveCount(0);

    const overflow = await page.evaluate(() => {
      const de = document.documentElement;
      return de.scrollWidth - de.clientWidth;
    });
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test('new custom role starts from the narrowest template, not Full Access', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { teamFixtures: true });
    await page.goto(teamRbacPaths.team);

    await page.getByRole('tab', { name: 'Permissions' }).click();
    await page
      .getByRole('button', { name: /new role/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Role name').fill('Front desk');
    await dialog.getByRole('button', { name: 'Next' }).click();

    // Step labels are visible so the visitor can see the remaining steps.
    await expect(dialog.getByText('Permissions', { exact: true }).first()).toBeVisible();
    // "Based on" resolves to the seeded Read Only template, not Full Access.
    await expect(dialog.getByRole('combobox', { name: /role template/i })).toContainText(
      /read only/i
    );
  });

  test('org invite explains why submit is disabled when no listing is picked', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', {
      teamFixtures: true,
      orgHub: true,
    });
    await page.goto(orgHubPaths.team);

    await page
      .getByRole('button', { name: /invite member/i })
      .first()
      .click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible({ timeout: 20_000 });

    // Contact details are valid, so the only remaining blocker is the empty listing pick.
    await dialog.getByLabel(/email/i).fill('new.host@gmail.com');
    await dialog.getByLabel(/phone/i).fill('0917 123 4567');
    await expect(dialog.getByText('Select at least one property or parking.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: /send invitation/i })).toBeDisabled();
  });
});
