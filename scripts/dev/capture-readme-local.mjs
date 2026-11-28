#!/usr/bin/env node
/**
 * Capture the README screenshots from a local stack.
 *
 *   ./dev.sh                     # or start the shared stack another way
 *   bun run ui                   # prints the sticky Vite port
 *   node scripts/dev/capture-readme-local.mjs http://127.0.0.1:5181
 *
 * Requires the canonical seed (`bun run seed:local`) and `bun run seed:attach-admin`,
 * because the host and guest shots sign in with the seeded test accounts through
 * the dev-only buttons on the auth pages.
 *
 * Options:
 *   --only landing-hero,host-dashboard   capture only the listed shots
 *   --out <dir>                          output directory (default docs/screenshots)
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? (args[onlyIndex + 1] || '').split(',').filter(Boolean) : [];
const outIndex = args.indexOf('--out');
const out = outIndex >= 0 ? args[outIndex + 1] : join(root, 'docs/screenshots');
const onlyValueIndex = onlyIndex >= 0 ? onlyIndex + 1 : -1;
const outValueIndex = outIndex >= 0 ? outIndex + 1 : -1;
const positional = args.filter(
  (arg, index) => !arg.startsWith('--') && index !== onlyValueIndex && index !== outValueIndex
);
const base = positional.find((arg) => arg.startsWith('http')) || 'http://127.0.0.1:5173';

mkdirSync(out, { recursive: true });

const ORG = '/org/kame-homes';
const PROP = `${ORG}/property/kame-home`;
const SEEDED_BOOKING = '5eed1000-0000-4000-8000-000000000031';

const browser = await chromium.launch({ headless: true });

async function open({ signedInAs } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
    locale: 'en-US',
    reducedMotion: 'reduce',
  });
  const page = await context.newPage();

  // The router waits on this public status probe before rendering the app. Under
  // load the local edge runtime intermittently 503s it, which strands the shell on
  // the boot screen, so answer it locally. No visual state depends on it.
  await page.route('**/get-public-platform-status*', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        success: true,
        data: { maintenanceMode: false, maintenanceMessage: null, signupsEnabled: true },
      }),
    })
  );

  await page.goto(`${base}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);
  const essential = page.getByRole('button', { name: /essential only/i });
  if (await essential.isVisible().catch(() => false)) {
    await essential.click().catch(() => {});
    await page.waitForTimeout(600);
  }

  if (signedInAs) {
    const path = signedInAs === 'host' ? '/for-hosts/login' : '/for-guests/login';
    const label = signedInAs === 'host' ? /local owner account/i : /local guest account/i;
    await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });

    let signedIn = false;
    for (let attempt = 0; attempt < 3 && !signedIn; attempt += 1) {
      const button = page.getByRole('button', { name: label });
      const ready = await button
        .waitFor({ state: 'visible', timeout: 20000 })
        .then(() => true)
        .catch(() => false);
      if (!ready) continue;
      await button.click().catch(() => {});
      signedIn = await page
        .waitForURL((url) => !url.pathname.includes('/login'), { timeout: 20000 })
        .then(() => true)
        .catch(() => false);
    }
    if (!signedIn) {
      throw new Error(
        `Could not sign in as ${signedInAs} from ${path}. Is the UI running in dev mode with the seeded test accounts?`
      );
    }
    await page.waitForTimeout(2500);
  }

  return { context, page };
}

/** Wait for the route skeleton to clear so shots never catch a loading state. */
async function waitReady(page, label) {
  await page
    .waitForFunction(() => !!document.querySelector('h1'), null, { timeout: 25000 })
    .catch(() => console.warn('  no heading yet:', label));

  const start = Date.now();
  let stableSince = null;
  while (Date.now() - start < 25000) {
    const busy = await page
      .evaluate(() => {
        let visible = 0;
        document.querySelectorAll('[aria-busy="true"]').forEach((node) => {
          const rect = node.getBoundingClientRect();
          const onScreen = rect.top < window.innerHeight && rect.bottom > 0;
          if (onScreen && rect.width > 4 && rect.height > 4) visible += 1;
        });
        return visible;
      })
      .catch(() => -1);
    if (busy === 0) {
      if (!stableSince) stableSince = Date.now();
      if (Date.now() - stableSince > 1200) return;
    } else {
      stableSince = null;
    }
    await page.waitForTimeout(400);
  }
  console.warn('  skeletons still visible:', label);
}

async function shot(page, name, path, { wait = 1200, before } = {}) {
  if (only.length && !only.includes(name)) return;
  console.log('capturing', name, path);
  await page.goto(`${base}${path}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(wait);
  await waitReady(page, name);
  if (before) await before(page);
  await page.evaluate(() => window.scrollTo(0, 0)).catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: join(out, `${name}.png`) });
}

async function captureGuest() {
  const { context, page } = await open();

  await shot(page, 'landing-hero', '/', { wait: 2500 });
  await shot(page, 'property-listing', '/properties/kame-home', { wait: 3000 });
  await shot(page, 'property-calendar', '/properties/kame-home/calendar', { wait: 3500 });
  await shot(page, 'for-hosts', '/for-hosts', { wait: 3000 });
  await shot(page, 'pricing', '/for-hosts/pricing', { wait: 5000 });

  if (!only.length || only.includes('sign-in')) {
    console.log('capturing sign-in');
    await page.goto(`${base}/for-hosts/login`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(2200);
    // Hide the dev-only test button so the shot matches production.
    await page
      .evaluate(() => {
        document.querySelectorAll('button').forEach((node) => {
          if (/local owner account/i.test(node.textContent || '')) node.remove();
        });
      })
      .catch(() => {});
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(out, 'sign-in.png') });
  }

  await context.close();
}

async function captureGuestPortal() {
  if (only.length && !only.includes('guest-form') && !only.includes('guest-portal')) return;
  const { context, page } = await open({ signedInAs: 'guest' });
  await shot(page, 'guest-form', '/properties/kame-home/form', { wait: 2500 });
  await shot(page, 'guest-portal', '/account/stays', { wait: 2500 });
  await context.close();
}

async function captureHost() {
  const hostShots = [
    'host-dashboard',
    'host-bookings',
    'host-board',
    'host-booking-detail',
    'host-messages',
    'host-pricing',
    'host-finance',
    'host-analytics',
    'host-marketing',
    'host-team',
    'host-org-dashboard',
    'admin-console',
  ];
  if (only.length && !hostShots.some((name) => only.includes(name))) return;

  const { context, page } = await open({ signedInAs: 'host' });

  await shot(page, 'host-dashboard', PROP, { wait: 3000 });
  await shot(page, 'host-bookings', `${PROP}/bookings`, { wait: 2500 });

  if (!only.length || only.includes('host-board')) {
    console.log('capturing host-board');
    await page.waitForTimeout(1500);
    await page
      .getByRole('button', { name: /choose booking view/i })
      .first()
      .click();
    await page.waitForTimeout(700);
    await page.getByRole('option', { name: 'Kanban', exact: true }).click();
    await page.waitForTimeout(3000);
    await waitReady(page, 'host-board');
    await page.screenshot({ path: join(out, 'host-board.png') });
  }

  await shot(page, 'host-booking-detail', `${PROP}/bookings/${SEEDED_BOOKING}`, { wait: 2500 });

  if (!only.length || only.includes('host-messages')) {
    console.log('capturing host-messages');
    await page.goto(`${base}${PROP}/messages`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    await waitReady(page, 'host-messages');
    const thread = page.getByText('Demo Guest', { exact: true }).first();
    const found = await thread
      .waitFor({ state: 'visible', timeout: 20000 })
      .then(() => true)
      .catch(() => false);
    if (found) {
      await thread.click();
      await page.waitForTimeout(1500);
      await waitReady(page, 'host-messages-thread');
    }
    await page.screenshot({ path: join(out, 'host-messages.png') });
  }

  await shot(page, 'host-pricing', `${PROP}/pricing`, { wait: 2500 });
  await shot(page, 'host-finance', `${PROP}/finance`, { wait: 3000 });
  await shot(page, 'host-analytics', `${PROP}/analytics`, { wait: 3000 });
  await shot(page, 'host-marketing', `${PROP}/marketing`, { wait: 3000 });

  if (!only.length || only.includes('host-team')) {
    await shot(page, 'host-team', `${PROP}/team`, {
      wait: 2500,
      before: async (target) => {
        const tab = target.getByRole('tab', { name: /permissions/i }).first();
        if (await tab.isVisible().catch(() => false)) {
          await tab.click();
          await target.waitForTimeout(1200);
          await waitReady(target, 'host-team-permissions');
        }
      },
    });
  }

  await shot(page, 'host-org-dashboard', `${ORG}/dashboard`, { wait: 3000 });
  await shot(page, 'admin-console', '/admin', { wait: 2500 });

  await context.close();
}

await captureGuest();
await captureGuestPortal();
await captureHost();
await browser.close();
console.log('done →', out);
