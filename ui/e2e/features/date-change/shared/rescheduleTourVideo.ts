import path from 'node:path';

import { chromium, type Browser, type BrowserContext, type Page } from '@playwright/test';

export function readPositiveIntEnv(name: string): number {
  const raw = process.env[name];
  if (!raw) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

/** Holds the current screen so a headed recording is watchable. No-op unless set. */
export async function demoPause(page: Page, multiplier = 1) {
  const pauseMs = readPositiveIntEnv('PLAYWRIGHT_DEMO_PAUSE_MS');
  if (!pauseMs) return;
  await page.waitForTimeout(Math.max(0, Math.round(pauseMs * multiplier)));
}

export type RescheduleTourWindows = {
  guestBrowser: Browser;
  hostBrowser: Browser;
  guestContext: BrowserContext;
  hostContext: BrowserContext;
  guestPage: Page;
  hostPage: Page;
};

/**
 * Two side-by-side browser windows, one per persona, each with its own `localStorage`
 * so the guest's and the host's sessions never collide. With `PLAYWRIGHT_RECORD_VIDEO=1`
 * each window's own `.webm` is written to `test-results/reschedule-tour/<role>/` on close.
 */
export async function launchRescheduleTourWindows(
  scenario: string
): Promise<RescheduleTourWindows> {
  const slowMo = readPositiveIntEnv('PLAYWRIGHT_SLOW_MO');
  const headless = process.env.PLAYWRIGHT_SIDE_BY_SIDE_HEADLESS === '1';
  const recordVideo = process.env.PLAYWRIGHT_RECORD_VIDEO === '1';
  const viewport = { width: 900, height: 980 };
  const videoDir = (role: 'guest' | 'host') =>
    path.join(process.cwd(), 'test-results', 'reschedule-tour', scenario, role);

  const guestBrowser = await chromium.launch({
    headless,
    slowMo,
    args: ['--window-position=0,40', '--window-size=900,1020'],
  });
  const hostBrowser = await chromium.launch({
    headless,
    slowMo,
    args: ['--window-position=920,40', '--window-size=900,1020'],
  });

  const guestContext = await guestBrowser.newContext({
    viewport,
    ...(recordVideo ? { recordVideo: { dir: videoDir('guest'), size: viewport } } : {}),
  });
  const hostContext = await hostBrowser.newContext({
    viewport,
    ...(recordVideo ? { recordVideo: { dir: videoDir('host'), size: viewport } } : {}),
  });
  const guestPage = await guestContext.newPage();
  const hostPage = await hostContext.newPage();

  return { guestBrowser, hostBrowser, guestContext, hostContext, guestPage, hostPage };
}

/** Closes contexts before browsers, so any recorded video is flushed to disk. */
export async function closeRescheduleTourWindows(windows: RescheduleTourWindows) {
  await windows.guestContext.close();
  await windows.hostContext.close();
  await windows.guestBrowser.close();
  await windows.hostBrowser.close();
}

export function rescheduleTourTimeoutMs(): number {
  const slowMo = readPositiveIntEnv('PLAYWRIGHT_SLOW_MO');
  const demoPauseMs = readPositiveIntEnv('PLAYWRIGHT_DEMO_PAUSE_MS');
  return slowMo || demoPauseMs ? 300_000 : 180_000;
}
