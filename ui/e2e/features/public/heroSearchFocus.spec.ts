import { expect, test } from '@playwright/test';

test.describe('@ci home search focus', () => {
  test('a slow calendar does not take focus back from the guest', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('kh-cookie-consent', 'declined'));
    // The calendar is a lazy chunk. Hold it until the guest has moved on.
    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route('**/components/ui/calendar.tsx*', async (route) => {
      await held;
      await route.fallback();
    });
    await page.goto('/');
    await page.getByRole('button', { name: /When/ }).first().click({ timeout: 20_000 });
    const next = page.getByRole('button', { name: 'Next', exact: true });
    await next.focus();
    release();
    await expect(page.locator('[data-day] button:not([disabled])').first()).toBeVisible();
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    );
    await expect(next).toBeFocused();
  });
});
