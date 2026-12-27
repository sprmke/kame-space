import { expect, test } from '@playwright/test';

import {
  FULL_ACCESS_PERMISSIONS,
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
  TEAM_E2E_PROPERTY_ID,
  TEAM_E2E_PROPERTY_SLUG,
  teamRbacPaths,
} from '../team/shared/propertyTeamRbacHarness';

test.describe('@ci property details beds and other channels', () => {
  test('host sets beds and other channels, and Save sends them', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'owner');
    await page.route('**/functions/v1/property-access**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            accessKind: 'owner',
            permissions: [...FULL_ACCESS_PERMISSIONS, 'settings.propertyDetails:edit'],
            memberId: null,
            propertyId: TEAM_E2E_PROPERTY_ID,
            orgSlug: TEAM_E2E_ORG_SLUG,
            orgName: 'Sample Stays PH',
            propertySlug: TEAM_E2E_PROPERTY_SLUG,
            propertyName: 'Solea Mactan',
            planLimited: false,
          },
        }),
      });
    });
    const saved: Record<string, unknown>[] = [];
    await page.route('**/functions/v1/update-property', async (route) => {
      const body = (route.request().postDataJSON() ?? {}) as Record<string, unknown>;
      saved.push(body);
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            property: {
              id: body.propertyId,
              name: 'Solea Mactan',
              slug: 'solea-mactan',
              type: 'condo',
              status: 'ACTIVE',
              settings: body.settings ?? {},
            },
          },
        }),
      });
    });

    await page.goto(teamRbacPaths.settings);
    await expect(page.locator('#property-name')).toBeVisible({ timeout: 20_000 });

    await page.getByRole('button', { name: 'Property Details' }).first().click();
    await expect(page.getByText('Not set', { exact: true })).toBeVisible();
    await page
      .getByText('Not set', { exact: true })
      .locator('..')
      .getByRole('button', { name: 'Manage' })
      .click();

    const sheet = page.getByRole('dialog', { name: 'Beds' });
    await expect(sheet).toBeVisible();
    // Closing an untouched sheet must not ask to save the suggested beds.
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    await page
      .getByText('Not set', { exact: true })
      .locator('..')
      .getByRole('button', { name: 'Manage' })
      .click();
    await expect(sheet).toBeVisible();
    // Starts from the unit type suggestion when beds are not set.
    await sheet.getByRole('button', { name: 'Add a sofa bed' }).click();
    await expect(sheet.getByText(/Sleeps about 4/)).toBeVisible();
    await sheet.getByRole('button', { name: 'Done' }).click();
    await expect(sheet).toHaveCount(0);

    await expect(page.getByText('1 queen bed · 1 sofa bed')).toBeVisible();

    const channels = page.getByRole('group', { name: 'Also listed on' });
    await channels.getByRole('button', { name: 'Airbnb' }).click();

    await page.getByRole('button', { name: 'Save Changes' }).first().click();
    await expect.poll(() => saved.length).toBeGreaterThan(0);
    const settings = saved.at(-1)?.settings as Record<string, unknown>;
    expect(settings.beds).toEqual([
      { type: 'queen', count: 1 },
      { type: 'sofa_bed', count: 1 },
    ]);
    expect(settings.listedOn).toEqual(['airbnb']);
  });
});
