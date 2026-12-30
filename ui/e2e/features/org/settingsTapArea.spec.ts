import { expect, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
  teamRbacPaths,
} from '../team/shared/propertyTeamRbacHarness';

test.describe('@ci settings tap areas', () => {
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
});
