import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
  teamRbacPaths,
} from '../team/shared/propertyTeamRbacHarness';

const TOKEN = `kame_agt_${'x'.repeat(43)}`;

/** Read from the layout, so an opening animation does not change the answer. */
async function expectTapHeight(buttons: Locator) {
  const heights = await buttons.evaluateAll((all) =>
    all.map((button) => (button as HTMLElement).offsetHeight)
  );
  expect(heights.length).toBeGreaterThan(0);
  expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
}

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
    const name = dialog.getByRole('textbox', { name: 'Name' });
    await expect(name).toBeFocused();
    await expect(name).toHaveAttribute('required');
    await name.fill('My agent');
    await expect(dialog.getByRole('note')).toContainText('finance, maintenance');
    await expect(dialog.getByRole('note')).toContainText('activity log');
    await dialog.getByRole('combobox', { name: 'Access' }).click();
    await page.getByRole('option', { name: 'Read and write' }).click();
    for (const change of [
      'change, move and cancel bookings',
      'change prices',
      'block and open dates',
      'add and edit finance and maintenance entries',
      'reply to guests',
    ]) {
      await expect(dialog.getByRole('note')).toContainText(change);
    }
    await dialog.getByRole('button', { name: 'Create' }).click();

    await expect(dialog.getByRole('textbox', { name: 'Token' })).toHaveValue(TOKEN);
    await expect(dialog.getByRole('textbox', { name: 'Token' })).toBeFocused();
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
    await expectTapHeight(confirm.getByRole('button'));
    // The shared confirm button is a green gradient unless it is switched off.
    const revoke = confirm.getByRole('button', { name: 'Revoke' });
    await expect(revoke).toHaveCSS('background-image', 'none');
    await expect(revoke).toHaveCSS('background-color', 'rgb(239, 67, 67)');
    await confirm.getByRole('button', { name: 'Revoke' }).click();
    await expect(dialog.getByText('No tokens yet')).toBeVisible();
    expect(posted[1]).toEqual({ action: 'revoke', id: 'token-1' });
  });

  async function openNewToken(page: Page) {
    await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
    const posted: unknown[] = [];
    await page.route('**/functions/v1/agent-tokens', (route) => {
      if (route.request().method() === 'POST') posted.push(route.request().postDataJSON());
      return route.fulfill({ json: { success: true, data: { tokens: [] } } });
    });
    await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);
    await page
      .locator('#section-agent-access')
      .getByRole('button', { name: 'Manage' })
      .click({ timeout: 20_000 });
    await page.getByRole('button', { name: 'New token' }).click();
    return posted;
  }

  test('asks before it drops a half-filled token form', async ({ page }) => {
    const posted = await openNewToken(page);
    const name = page.getByRole('textbox', { name: 'Name', exact: true });
    const confirm = page.getByRole('alertdialog', { name: 'Discard your changes?' });
    await name.fill('Draft');
    await page.keyboard.press('Escape');
    await expect(confirm.getByRole('button')).toHaveText(['Keep editing', 'Discard']);
    await expectTapHeight(confirm.getByRole('button'));
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(name).toHaveValue('Draft');

    // The guard ignores a close right after Keep editing, so try until it asks again.
    await expect(async () => {
      await page.getByRole('button', { name: 'Cancel' }).click();
      await expect(confirm).toBeVisible({ timeout: 300 });
    }).toPass();
    await confirm.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('dialog').getByText('No tokens yet')).toBeVisible();

    await page.getByRole('button', { name: 'New token' }).click();
    await expect(name).toHaveValue('');
    await page.getByRole('combobox', { name: 'Expires after' }).click();
    await page.getByRole('option', { name: '30 days' }).click();
    await expect(page.getByRole('listbox')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await confirm.getByRole('button', { name: 'Discard' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(posted).toEqual([]);
  });

  test('stays open while a token is being created', async ({ page }) => {
    await openNewToken(page);
    let answer = () => {};
    const answered = new Promise<void>((resolve) => (answer = resolve));
    await page.route('**/functions/v1/agent-tokens', async (route) => {
      if (route.request().method() === 'GET') {
        await route.fulfill({ json: { success: true, data: { tokens: [] } } });
        return;
      }
      await answered;
      const agentToken = { id: 'token-1', name: 'Draft', prefix: 'kame_agt_xxxxxx' };
      await route.fulfill({ json: { success: true, data: { token: TOKEN, agentToken } } });
    });
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Draft');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('alertdialog')).toHaveCount(0);
    answer();
    const token = page.getByRole('textbox', { name: 'Token' });
    await expect(token).toHaveValue(TOKEN);

    // The token shows only once: nothing but Done closes it.
    await page.keyboard.press('Escape');
    await page.mouse.click(5, 5);
    await expect(token).toHaveValue(TOKEN);
    await expect(page.getByRole('dialog').getByRole('button')).toHaveText(['Copy', 'Done']);
    const confirm = page.getByRole('alertdialog', { name: 'Leave this screen?' });
    await page.keyboard.press('F5');
    await expect(confirm).toContainText(
      'You cannot see this token again. It works until it expires or you revoke it.'
    );
    await expect(confirm.getByRole('button')).toHaveText(['Stay', 'Leave']);
    await expectTapHeight(confirm.getByRole('button'));
    await confirm.getByRole('button', { name: 'Stay' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(token).toHaveValue(TOKEN);
    await page.getByRole('button', { name: 'Done' }).click();
    await expect(token).toHaveCount(0);
  });

  test('asks in its own words before another page opens, until the question is gone', async ({
    page,
  }) => {
    await openNewToken(page);
    await page.route('**/functions/v1/agent-tokens', (route) => {
      const agentToken = { id: 'token-1', name: 'Draft', prefix: 'kame_agt_xxxxxx' };
      const data =
        route.request().method() === 'GET' ? { tokens: [] } : { token: TOKEN, agentToken };
      return route.fulfill({ json: { success: true, data } });
    });
    await page.getByRole('textbox', { name: 'Name', exact: true }).fill('Draft');
    await page.getByRole('button', { name: 'Create' }).click();
    const token = page.getByRole('textbox', { name: 'Token' });
    await expect(token).toHaveValue(TOKEN);

    // Every title the question ever shows, also while it fades out.
    const titles = await page.evaluateHandle(() => {
      const seen = new Set<string>();
      const note = () => {
        const title = document.querySelector('[role="alertdialog"] h2')?.textContent;
        if (title) seen.add(title);
      };
      new MutationObserver(note).observe(document.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
      return seen;
    });
    // The dialog covers the menu, so the link is followed from code.
    const openAnotherPage = () =>
      page.evaluate(() => {
        const link = document.querySelector<HTMLAnchorElement>(
          'a[href^="/org/"]:not([href*="/settings"])'
        );
        link?.click();
        return link !== null;
      });
    const confirm = page.getByRole('alertdialog');
    expect(await openAnotherPage()).toBe(true);
    await confirm.getByRole('button', { name: 'Stay' }).click();
    await expect(confirm).toHaveCount(0);
    await expect(token).toHaveValue(TOKEN);
    expect(await openAnotherPage()).toBe(true);
    await confirm.getByRole('button', { name: 'Leave' }).click();
    await expect(page).not.toHaveURL(/\/settings/);
    await expect(confirm).toHaveCount(0);
    expect(await titles.evaluate((seen) => [...seen])).toEqual(['Leave this screen?']);
  });

  test('Manage has a 44px tap area on tablets', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
    await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);
    const manage = page.locator('#section-agent-access').getByRole('button', { name: 'Manage' });
    await manage.scrollIntoViewIfNeeded({ timeout: 20_000 });
    const hits = await manage.evaluate((button) => {
      const box = button.getBoundingClientRect();
      const x = box.x + box.width / 2;
      const middle = box.y + box.height / 2;
      return [-21, 21].map((y) => document.elementFromPoint(x, middle + y) === button);
    });
    expect(hits).toEqual([true, true]);
  });

  for (const [name, path, lastButton] of [
    ['organization', `/org/${TEAM_E2E_ORG_SLUG}/settings`, 'Delete organization'],
    ['property', teamRbacPaths.settings, 'Copy Google Maps link'],
  ])
    for (const width of [375, 768, 1440]) {
      test(`every small ${name} settings button has a 44px tap area at ${width}px`, async ({
        page,
      }) => {
        await page.addInitScript(() => localStorage.setItem('kh-cookie-consent', 'declined'));
        await page.setViewportSize({ width, height: 1024 });
        await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
        await page.goto(path);
        await expect(page.getByRole('button', { name: lastButton })).toBeVisible({
          timeout: 20_000,
        });
        // A disabled button lets taps through; here each one must answer as if enabled.
        await page.addStyleTag({ content: '.settings-action{pointer-events:auto!important}' });
        const missed = await page.locator('.settings-action:visible').evaluateAll((all) =>
          all.flatMap((button) => {
            button.scrollIntoView({ block: 'center', behavior: 'instant' });
            const box = button.getBoundingClientRect();
            const x = box.x + box.width / 2;
            const y = box.y + box.height / 2;
            const points = [
              [x, y - 22],
              [x, y + 22],
              [x - 22, y],
              [x + 22, y],
            ];
            const hit = points.every(([px, py]) =>
              button.contains(document.elementFromPoint(px, py))
            );
            return hit ? [] : [button.textContent || button.getAttribute('aria-label')];
          })
        );
        expect(missed).toEqual([]);
      });
    }

  for (const width of [375, 768]) {
    test(`picks access and expiry from a sheet at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 1024 });
      await openNewToken(page);
      for (const [label, from, to] of [
        ['Access', 'Read only', 'Read and write'],
        ['Expires after', '180 days', '30 days'],
      ]) {
        await page.getByRole('button', { name: `${label} ${from}` }).click();
        const sheet = page.getByRole('dialog', { name: label });
        const option = sheet.getByRole('option', { name: to });
        expect((await option.boundingBox())!.height).toBeGreaterThanOrEqual(48);
        await option.click();
        await expect(sheet).toHaveCount(0);
        await expect(page.getByRole('button', { name: `${label} ${to}` })).toBeVisible();
      }
      await expect(page.getByRole('note')).toContainText('cancel bookings');
    });
  }
});
