/**
 * Team module tour harness — real local Supabase, slow-motion recording, screenshots.
 *
 * Unlike `propertyTeamRbacHarness` (mocked edge functions), this walks the seeded
 * `kame-homes` org: real roles, real members, real invitations. It therefore needs a
 * running local stack (`./dev.sh`) and is tagged `@demo`, so CI never runs it.
 *
 *   bun run test:e2e:team:tour:video
 *   → test-results/team-audit/<viewport>/<step>.png + video.webm
 */

import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';

export const ORG_SLUG = 'kame-homes';
export const PROPERTY_SLUG = 'kame-home';
export const PARKING_SLUG = 'monaco-level-2-slot-27';

export const teamTourPaths = {
  org: `/org/${ORG_SLUG}/team`,
  property: `/org/${ORG_SLUG}/property/${PROPERTY_SLUG}/team`,
  parking: `/org/${ORG_SLUG}/parking/${PARKING_SLUG}/team`,
};

/** Seeded by `bun run db:reset` — see docs/guides/testing/local-seed-data.md. */
const SEED_OWNER = { email: 'seed-owner@example.com', password: 'seed-password' };

/** `sb-127-auth-token` — matches ui/e2e/shared/ids.ts for the 127.0.0.1 Supabase host. */
const AUTH_STORAGE_KEY = 'sb-127-auth-token';

function readDevEnv(): { url: string; anonKey: string } {
  const raw = readFileSync('ui/.env.development', 'utf8');
  const env: Record<string, string> = {};
  for (const line of raw.split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (match) env[match[1]] = match[2].replace(/^['"]|['"]$/g, '');
  }
  return {
    url: env.VITE_SUPABASE_PROJECT_URL ?? 'http://127.0.0.1:54321',
    anonKey: env.VITE_SUPABASE_ANON_KEY ?? '',
  };
}

/**
 * Signs in with the seeded owner through the Supabase password grant, then seeds the
 * session into localStorage. Deterministic and fast, unlike driving the login form,
 * and it works whether or not the dev-only login button is rendered.
 */
export async function signInAsSeedOwner(page: Page): Promise<void> {
  const { url, anonKey } = readDevEnv();
  const response = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: anonKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(SEED_OWNER),
  });
  if (!response.ok) {
    throw new Error(
      `Seed owner sign-in failed (${response.status}). Is the local stack seeded? ` +
        `Run ./dev.sh and bun run seed:local.\n${await response.text()}`
    );
  }
  const session = (await response.json()) as Record<string, unknown>;
  await page.addInitScript(
    ({ key, value }) => {
      window.localStorage.setItem(key, JSON.stringify(value));
    },
    { key: AUTH_STORAGE_KEY, value: session }
  );
}

/** Holds the frame so a recorded video is watchable. No-op in CI runs. */
export async function demoPause(page: Page, multiplier = 1): Promise<void> {
  const raw = process.env.PLAYWRIGHT_DEMO_PAUSE_MS;
  const ms = raw ? Number.parseInt(raw, 10) : 0;
  if (!ms || !Number.isFinite(ms)) return;
  await page.waitForTimeout(Math.round(ms * multiplier));
}

const auditRoot = 'test-results/team-audit';

/** Full-page screenshot for the written audit; named by viewport bucket. */
export async function capture(page: Page, name: string): Promise<void> {
  const width = page.viewportSize()?.width ?? 1440;
  const bucket = width < 640 ? 'phone' : width < 1024 ? 'tablet' : 'desktop';
  await page.screenshot({
    path: `${auditRoot}/${bucket}/${String(name).replace(/[^a-z0-9-_]+/gi, '-')}.png`,
    fullPage: true,
    animations: 'disabled',
  });
}

/**
 * Opens a team route and waits for the skeleton to hand over to real content.
 *
 * Retries the navigation: several worktrees share one local edge runtime, and a cold
 * boot occasionally gets a 503 that leaves the SPA on its loading fallback. A reload
 * clears it, and a tour that dies on shared-infra noise is a tour nobody runs.
 */
export async function openTeam(
  page: Page,
  scope: 'org' | 'property' | 'parking',
  attempts = 4
): Promise<void> {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    await page.goto(teamTourPaths[scope]);
    try {
      await page.getByRole('tablist').first().waitFor({ timeout: 25_000 });
      // Stat cards are the last thing to hydrate from the team payload.
      await page.getByText('Pending Invites').first().waitFor({ timeout: 25_000 });
      await demoPause(page, 1.2);
      return;
    } catch (error) {
      if (attempt === attempts) {
        throw new Error(
          `Team page (${scope}) never finished booting after ${attempts} attempts. ` +
            `Check the local edge runtime: docker logs supabase_edge_runtime_guest-form-management`,
          { cause: error }
        );
      }
      await page.waitForTimeout(1500);
    }
  }
}

/**
 * Switches a same-named tab. Clicked by index because below `sm` the tab label is
 * `display:none` and the icon is `aria-hidden`, so the tab has no accessible name
 * (reported as audit finding A11Y-1).
 */
export async function openTab(page: Page, name: 'Members' | 'Invitations' | 'Permissions') {
  const index = { Members: 0, Invitations: 1, Permissions: 2 }[name];
  const byName = page.getByRole('tab', { name: new RegExp(name, 'i') });
  if ((await byName.count()) > 0) {
    await byName.first().click();
  } else {
    await page.getByRole('tab').nth(index).click();
  }
  await demoPause(page, 1);
}

/** Opens the overflow menu for a named member row. */
export async function openMemberActions(page: Page, name: string) {
  await page
    .getByRole('button', { name: `Manage ${name}` })
    .first()
    .click();
  await demoPause(page, 1.2);
}

/** Opens the first row's overflow menu in the members list. */
export async function openFirstMemberActions(page: Page) {
  await page
    .getByRole('button', { name: /^manage/i })
    .first()
    .click();
  await demoPause(page, 1.2);
}
