import { expect, test } from '@playwright/test';

import {
  installPropertyTeamRbacMocks,
  TEAM_E2E_ORG_SLUG,
} from '../team/shared/propertyTeamRbacHarness';

const BUSY_MONTH_PLATFORM_USAGE = {
  todayCallCount: 42,
  dailyCallLimit: 100,
  monthCallCount: 1234,
  monthlyCallLimit: 5000,
  todayCostUsd: 12.34,
  dailyCostUsdLimit: 25,
  monthCreditsConsumed: 620,
  monthlyCreditLimit: 1000,
  walletBalanceCredits: 0,
  planTier: 'pro',
  quotaExceeded: false,
};

const ASSISTANT_SETTINGS = {
  enabled: true,
  disabledPropertyIds: [],
  platformEnabled: true,
  monthlyMessageLimit: 1000,
  usage: { monthMessageCount: 450, monthWriteActionCount: 87, monthCreditsConsumed: 1620 },
};

const VOICE_USAGE = {
  sessionsToday: 12,
  sessionsLast30Days: 345,
  avgDurationSeconds: 754,
  estimatedCostUsdLast30Days: 123.45,
  failureRate: 12.5,
  handoffRate: 33.3,
};

const VALUES = [
  '42 / 100',
  '1234 / 5000',
  '$12.34 / $25',
  'pro',
  '450 / 1000',
  '87',
  '~1,620',
  '12',
  '345',
  '12m 34s',
  '$123.45',
  '12.5%',
  '33.3%',
];

test.describe('@ci org AI usage values', () => {
  for (const width of [375, 768, 1024, 1280]) {
    test(`every usage value is fully readable at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await installPropertyTeamRbacMocks(page, 'full_access', { orgHub: true });
      for (const [fn, data] of [
        ['ai-platform-usage', BUSY_MONTH_PLATFORM_USAGE],
        ['dashboard-assistant-settings', ASSISTANT_SETTINGS],
        ['voice-receptionist-usage', VOICE_USAGE],
      ] as const) {
        await page.route(`**/functions/v1/${fn}?*`, (route) =>
          route.fulfill({ json: { success: true, data } })
        );
      }
      await page.goto(`/org/${TEAM_E2E_ORG_SLUG}/settings`);

      const section = page.locator('#section-ai');
      const statValues = section.locator('p.tabular-nums');
      await expect(statValues).toHaveText(VALUES, { timeout: 20_000 });

      const cutOrSplit = await statValues.evaluateAll((values) =>
        values
          .filter(
            (value) =>
              value.scrollWidth > value.clientWidth ||
              value.clientHeight >= 2 * parseFloat(getComputedStyle(value).lineHeight)
          )
          .map((value) => value.textContent)
      );
      expect(cutOrSplit).toEqual([]);
    });
  }
});
