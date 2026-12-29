import { expect, test, type Page } from '@playwright/test';

import {
  installAssistantConfirmMocks,
  openAssistantPanel,
  sendAssistantMessage,
} from './shared/assistantConfirmHarness';

const LIMIT_MESSAGE =
  'Daily AI limit reached for this organization. It resets at 8 AM Manila time.';

async function failTurnsWith(page: Page, event: { message: string; limitReached?: boolean }) {
  await page.route('**/functions/v1/dashboard-assistant-chat', (route) =>
    route.fulfill({
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ type: 'error', ...event })}\n\n`,
    })
  );
}

test.describe('@ci AI assistant - failed turn', () => {
  test('a turn refused by an AI limit offers no Retry', async ({ page }) => {
    await installAssistantConfirmMocks(page);
    await failTurnsWith(page, { message: LIMIT_MESSAGE, limitReached: true });
    await openAssistantPanel(page);
    await sendAssistantMessage(page, 'How many check-ins today?');

    const panel = page.getByRole('dialog', { name: 'AI Assistant' });
    await expect(panel.getByRole('alert')).toContainText(LIMIT_MESSAGE);
    await expect(panel.getByRole('button', { name: 'Retry' })).toHaveCount(0);
  });

  test('any other failed turn keeps Retry', async ({ page }) => {
    await installAssistantConfirmMocks(page);
    await failTurnsWith(page, { message: 'Turn failed' });
    await openAssistantPanel(page);
    await sendAssistantMessage(page, 'How many check-ins today?');

    const panel = page.getByRole('dialog', { name: 'AI Assistant' });
    await expect(panel.getByRole('alert')).toContainText('Turn failed');
    await expect(panel.getByRole('button', { name: 'Retry' })).toBeVisible();
  });
});
