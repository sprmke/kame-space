import { expect, type Page, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
  TEAM_E2E_PROPERTY_ID,
} from '../team/shared/propertyTeamRbacHarness';

const NOTES = [
  {
    id: 'memory-e2e-1',
    scope: 'organization',
    propertyId: null,
    conversationId: null,
    kind: 'procedure',
    content: 'Take a photo after every repair.',
    createdAt: '2026-12-20T00:00:00Z',
    updatedAt: '2026-12-20T00:00:00Z',
  },
  {
    id: 'memory-e2e-2',
    scope: 'property',
    propertyId: TEAM_E2E_PROPERTY_ID,
    conversationId: null,
    kind: 'fact',
    content: 'Our plumber is Mang Jun. Call him first for leaks.',
    createdAt: '2026-12-21T00:00:00Z',
    updatedAt: '2026-12-21T00:00:00Z',
  },
];

async function installAgentMemoryMocks(page: Page, { canEdit = true } = {}) {
  await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
  await page.route('**/functions/v1/agent-settings**', (route) =>
    route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: {
          settings: {
            organizationId: 'org',
            enabled: true,
            autonomy: {},
            notifyGuest: true,
            disabledPropertyIds: [],
            updatedAt: null,
          },
          planEligible: true,
          aiBlocker: null,
          actions: [],
          stats: {},
        },
      }),
    })
  );
  let notes = [...NOTES];
  await page.route('**/functions/v1/agent-memories**', async (route) => {
    const method = route.request().method();
    if (method === 'GET') {
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          data: {
            memories: notes,
            atLimit: false,
            limit: 200,
            canEdit,
            editablePropertyIds: [TEAM_E2E_PROPERTY_ID],
          },
        }),
      });
      return;
    }
    const body = method === 'POST' ? route.request().postDataJSON() : {};
    const memory = {
      ...NOTES[0],
      id: method === 'POST' ? 'memory-e2e-new' : NOTES[0].id,
      ...body,
    };
    if (method === 'POST') notes = [memory, ...notes];
    if (method === 'DELETE') notes = notes.filter((n) => n.id !== memory.id);
    await route.fulfill({
      contentType: 'application/json',
      body: JSON.stringify({ success: true, data: { memory } }),
    });
  });
}

async function openMemories(page: Page) {
  await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);
  const group = page.getByRole('heading', { name: 'What the AI knows', exact: true });
  await group.scrollIntoViewIfNeeded({ timeout: 20_000 });
  await expect(group).toBeVisible();
}

test.describe('@ci org settings: what the AI knows', () => {
  test('lists notes by scope and adds a property note', async ({ page }) => {
    await installAgentMemoryMocks(page);
    await openMemories(page);

    await expect(page.getByRole('region', { name: 'All properties' })).toContainText(
      'Take a photo after every repair.'
    );
    await expect(page.getByRole('region', { name: 'Solea Mactan' })).toContainText('Mang Jun');

    await page.getByRole('button', { name: 'Add note' }).click();
    await page
      .getByRole('dialog')
      .getByLabel('Note', { exact: true })
      .fill('Gate code changes every month.');
    await page.getByRole('radio', { name: 'Preference' }).click();
    await page.getByRole('combobox', { name: 'Applies to' }).click();
    await page.getByRole('option', { name: 'Solea Mactan' }).click();

    const post = page.waitForRequest(
      (req) => req.url().includes('/functions/v1/agent-memories') && req.method() === 'POST'
    );
    await page.getByRole('button', { name: 'Save note' }).click();
    expect((await post).postDataJSON()).toEqual({
      scope: 'property',
      propertyId: TEAM_E2E_PROPERTY_ID,
      kind: 'preference',
      content: 'Gate code changes every month.',
    });
    await expect(page.getByRole('region', { name: 'Solea Mactan' })).toContainText(
      'Gate code changes every month.'
    );
  });

  test('removes a note after the confirm', async ({ page }) => {
    await installAgentMemoryMocks(page);
    await openMemories(page);

    const remove = page.waitForRequest(
      (req) =>
        req.url().includes('/functions/v1/agent-memories') &&
        req.url().includes('id=memory-e2e-1') &&
        req.method() === 'DELETE'
    );
    await page
      .getByRole('region', { name: 'All properties' })
      .getByRole('button', { name: 'Remove note' })
      .click();
    await page.getByRole('button', { name: 'Remove', exact: true }).click();
    await remove;
    await expect(page.getByText('Take a photo after every repair.')).toHaveCount(0);
  });

  test('members who cannot edit see notes without buttons', async ({ page }) => {
    await installAgentMemoryMocks(page, { canEdit: false });
    await openMemories(page);
    await expect(
      page.getByText('Our plumber is Mang Jun. Call him first for leaks.')
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add note' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Edit note' })).toHaveCount(0);
  });
});
