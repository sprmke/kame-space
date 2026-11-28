import { mkdirSync } from 'node:fs';
import path from 'node:path';

import { expect as baseExpect, test } from '@playwright/test';

import {
  installLiveBrowserMocks,
  installVoiceReceptionistMocks,
  VOICE_CHAT_PATH,
} from './shared/voiceReceptionistHarness';
import { installAiControlsMocks } from '../admin/shared/aiControlsHarness';


import type { Page } from '@playwright/test';

/**
 * Captures the pre-change UI at 375, 768, 1024 and 1440 from `origin/main`. This spec lives only
 * in the before worktree; it is not committed. The after spec mirrors the same states.
 */

const expect = baseExpect.configure({ timeout: 20_000 });

const WIDTHS = [
  { width: 375, height: 812 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1440, height: 960 },
] as const;

const DIR = path.resolve(
  process.cwd(),
  process.env.AI_RECEPTIONIST_MATRIX_DIR ?? 'test-results/ai-receptionist-matrix/before'
);
mkdirSync(DIR, { recursive: true });

async function shot(page: Page, name: string) {
  await page.screenshot({ path: path.join(DIR, `${name}.png`), animations: 'disabled' });
}

async function openOldPanel(page: Page) {
  await page.goto(VOICE_CHAT_PATH);
  await page.getByRole('button', { name: 'Chat options' }).click();
  await page.getByText('Talk to receptionist', { exact: true }).click();
  await expect(page.getByRole('heading', { name: 'AI voice receptionist' })).toBeVisible();
}

async function startOldCall(page: Page) {
  await page.getByRole('button', { name: 'Start call' }).click();
  await expect(page.getByRole('button', { name: 'End call' })).toBeVisible();
  await page.waitForTimeout(900);
}

test.describe.configure({ timeout: 120_000 });

test.describe('@demo old receptionist matrix', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem('kh-cookie-consent', 'declined');
      } catch {
        // private mode
      }
    });
  });

  test('entry', async ({ page }) => {
    await installVoiceReceptionistMocks(page);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await page.goto(VOICE_CHAT_PATH);
      await expect(page.getByRole('button', { name: 'Chat options' })).toBeVisible();
      await shot(page, `before-entry-${size.width}`);
    }
  });

  test('disclosure', async ({ page }) => {
    await installVoiceReceptionistMocks(page);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await openOldPanel(page);
      await shot(page, `before-disclosure-${size.width}`);
    }
  });

  test('in call near the cap and the handoff footer', async ({ page }) => {
    await installVoiceReceptionistMocks(page, { liveSession: true, maxSessionSeconds: 50 });
    await installLiveBrowserMocks(page);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await openOldPanel(page);
      await startOldCall(page);
      await shot(page, `before-in-call-${size.width}`);
      await shot(page, `before-handoff-${size.width}`);
      await page.getByRole('button', { name: 'End call' }).click();
      await expect(page.getByRole('button', { name: 'Done' })).toBeVisible();
    }
  });

  test('ended state before delete', async ({ page }) => {
    await installVoiceReceptionistMocks(page, { liveSession: true });
    await installLiveBrowserMocks(page);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await openOldPanel(page);
      await startOldCall(page);
      await page.getByRole('button', { name: 'End call' }).click();
      await expect(page.getByText('Call ended', { exact: true })).toBeVisible();
      await shot(page, `before-ended-${size.width}`);
    }
  });

  test('mic blocked', async ({ page }) => {
    await installVoiceReceptionistMocks(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'mediaDevices', {
        configurable: true,
        value: {
          getUserMedia: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')),
        },
      });
    });
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await openOldPanel(page);
      await page.getByRole('button', { name: 'Start call' }).click();
      await expect(page.getByRole('alert')).toContainText('Microphone access is blocked');
      await shot(page, `before-mic-blocked-${size.width}`);
    }
  });

  test('super admin controls and the number grid', async ({ page }) => {
    const patches: Array<Record<string, unknown>> = [];
    await installAiControlsMocks(page, patches);
    for (const size of WIDTHS) {
      await page.setViewportSize(size);
      await page.goto('/admin/ai?tab=controls');
      await expect(page.getByText('Platform AI', { exact: true })).toBeVisible();
      await shot(page, `before-controls-top-${size.width}`);

      const daily = page.getByLabel('Daily calls');
      await daily.scrollIntoViewIfNeeded();
      await daily.fill('0');
      await page.keyboard.press('Tab');
      await shot(page, `before-numbers-${size.width}`);
    }
  });
});
