import { expect, type Page } from '@playwright/test';

/** Desktop AI assistant launcher (v3 retired the Quick Access hub). */
export function quickAccessFab(page: Page) {
  return page.getByRole('button', { name: 'Open AI assistant' });
}

/** Open the Advanced-mode AI assistant panel from the desktop FAB. */
export async function openAssistantFromQuickAccess(page: Page) {
  const launcher = quickAccessFab(page);
  await expect(launcher).toBeVisible({ timeout: 20_000 });
  await launcher.click();
}
