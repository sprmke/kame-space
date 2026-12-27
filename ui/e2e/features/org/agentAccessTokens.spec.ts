import { expect, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
} from '../team/shared/propertyTeamRbacHarness';

const TOKEN = `kame_agt_${'x'.repeat(43)}`;

test.describe('@ci agent access', () => {
  test('creates a token, shows it once and revokes it after a confirm', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
    let tokens: Array<Record<string, unknown>> = [];
    const posted: unknown[] = [];
    await page.route('**/functions/v1/agent-tokens', async (route) => {
      const body = route.request().method() === 'POST' ? route.request().postDataJSON() : null;
      let data: unknown = { tokens };
      if (body) posted.push(body);
      if (body?.action === 'create') {
        const agentToken = {
          id: 'token-1',
          name: body.name,
          prefix: TOKEN.slice(0, 15),
          scopes: ['read', 'write'],
          expiresAt: '2099-01-01T00:00:00.000Z',
          lastUsedAt: null,
        };
        tokens = [agentToken];
        data = { token: TOKEN, agentToken };
      }
      if (body?.action === 'revoke') tokens = [];
      await route.fulfill({ json: { success: true, data } });
    });

    await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);
    const section = page.locator('#section-agent-access');
    await section.getByRole('button', { name: 'Manage' }).click({ timeout: 20_000 });
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('No tokens yet')).toBeVisible();

    await dialog.getByRole('button', { name: 'New token' }).click();
    await expect(dialog.getByRole('button', { name: 'Create' })).toBeDisabled();
    await dialog.getByRole('textbox', { name: 'Name' }).fill('My agent');
    await dialog.getByRole('combobox', { name: 'Access' }).click();
    await page.getByRole('option', { name: 'Read and write' }).click();
    await expect(dialog.getByRole('note')).toContainText('Can change bookings');
    await dialog.getByRole('button', { name: 'Create' }).click();

    await expect(dialog.getByRole('textbox', { name: 'Token' })).toHaveValue(TOKEN);
    expect(posted).toEqual([
      { action: 'create', name: 'My agent', access: 'write', expiresInDays: 180 },
    ]);
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog.getByText('My agent')).toBeVisible();
    await expect(page.locator('body')).not.toContainText(TOKEN);
    await expect(page.locator(`input[value="${TOKEN}"]`)).toHaveCount(0);

    await dialog.getByRole('button', { name: 'Revoke My agent' }).click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('Revoke My agent?');
    expect(posted).toHaveLength(1);
    await confirm.getByRole('button', { name: 'Revoke' }).click();
    await expect(dialog.getByText('No tokens yet')).toBeVisible();
    expect(posted[1]).toEqual({ action: 'revoke', id: 'token-1' });
  });

  test('asks before it drops a half-filled token form', async ({ page }) => {
    await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
    await page.route('**/functions/v1/agent-tokens', (route) =>
      route.fulfill({ json: { success: true, data: { tokens: [] } } })
    );
    await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);
    await page
      .locator('#section-agent-access')
      .getByRole('button', { name: 'Manage' })
      .click({ timeout: 20_000 });
    await page.getByRole('button', { name: 'New token' }).click();
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Draft');
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Keep editing' }).click();
    await expect(page.getByRole('textbox', { name: 'Name', exact: true })).toHaveValue('Draft');
  });
});
