#!/usr/bin/env node
/**
 * Save a Playwright storageState for the seeded local host or guest account.
 *
 * Screenshot and video scripts reuse it instead of repeating the login:
 *
 *   const context = await browser.newContext({ storageState: statePath });
 *
 * The state file holds local Supabase tokens, so it lives in the local evidence
 * root (outside every worktree), never in git. See `.cursor/rules/local-evidence.mdc`.
 *
 * Usage:
 *   bun scripts/testing/save-auth-state.mjs                 # host -> <evidence>/auth/host.json
 *   bun scripts/testing/save-auth-state.mjs --role guest
 *   bun scripts/testing/save-auth-state.mjs --base-url http://127.0.0.1:5173 --out /tmp/host.json
 *
 * The local stack must be running (`bun run start:supabase`) and Vite must be
 * serving this worktree (`bun run ui`). The seed owner signs in through the
 * dev-only "Use local owner account" button (`bun run seed:local`).
 */

import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');

const ROLES = {
  host: { path: '/for-hosts/login', button: 'Use local owner account' },
  guest: { path: '/for-guests/login', button: 'Use local guest account' },
};

function parseArgs(argv) {
  const args = { role: 'host', out: '', baseUrl: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const key = argv[i];
    const value = argv[i + 1];
    if (key === '--role') {
      args.role = value;
      i += 1;
    } else if (key === '--out') {
      args.out = value;
      i += 1;
    } else if (key === '--base-url') {
      args.baseUrl = value;
      i += 1;
    } else if (key === '-h' || key === '--help') {
      console.log('Usage: bun scripts/testing/save-auth-state.mjs [--role host|guest] [--out path] [--base-url url]');
      process.exit(0);
    }
  }
  return args;
}

function evidenceRoot() {
  if (process.env.KAME_LOCAL_EVIDENCE_ROOT) return process.env.KAME_LOCAL_EVIDENCE_ROOT;
  if (root.includes('/orca/workspaces/') || existsSync(join(root, '..', '.local-evidence'))) {
    return join(root, '..', '.local-evidence');
  }
  return join(homedir(), '.local', 'share', 'kame-space', 'evidence');
}

function worktreeBaseUrl() {
  const portFile = join(root, '.local', 'vite-port');
  if (!existsSync(portFile)) return '';
  const port = readFileSync(portFile, 'utf8').trim();
  return port ? `http://127.0.0.1:${port}` : '';
}

const args = parseArgs(process.argv.slice(2));
const role = ROLES[args.role];
if (!role) {
  console.error(`Unknown role "${args.role}". Use host or guest.`);
  process.exit(1);
}

const baseUrl = (args.baseUrl || process.env.E2E_BASE_URL || worktreeBaseUrl()).replace(/\/+$/, '');
if (!baseUrl) {
  console.error('No base URL. Start the UI with `bun run ui` or pass --base-url.');
  process.exit(1);
}

const outPath = args.out || join(evidenceRoot(), 'auth', `${args.role}.json`);
mkdirSync(dirname(outPath), { recursive: true });

function isLoopbackHostname(hostname) {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

const parsedBaseUrl = new URL(baseUrl);
if (!isLoopbackHostname(parsedBaseUrl.hostname)) {
  console.error(`Refusing to capture auth state from non-local URL "${baseUrl}".`);
  process.exit(1);
}

const SUPABASE_PATH = /^\/(auth|rest|functions|realtime)\/v1(\/|$)/;

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const blockedHosts = new Set();
  await context.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (SUPABASE_PATH.test(url.pathname) && !isLoopbackHostname(url.hostname)) {
      blockedHosts.add(url.origin);
      return route.abort();
    }
    return route.continue();
  });
  const page = await context.newPage();
  await page.goto(`${baseUrl}${role.path}`, { waitUntil: 'domcontentloaded', timeout: 30000 });

  const button = page.getByRole('button', { name: role.button });
  await button.waitFor({ state: 'visible', timeout: 20000 });
  await button.click();

  try {
    await page.waitForFunction(
      () => Object.keys(window.localStorage).some((key) => key.startsWith('sb-') && key.endsWith('-auth-token')),
      undefined,
      { timeout: 30000 }
    );
    if (blockedHosts.size > 0) {
      throw new Error(`Refusing to sign in to hosted Supabase (${[...blockedHosts].join(', ')}). Use a local Supabase stack.`);
    }
  } catch (error) {
    if (blockedHosts.size > 0) {
      throw new Error(`Refusing to sign in to hosted Supabase (${[...blockedHosts].join(', ')}). Use a local Supabase stack.`);
    }
    throw error;
  }

  await context.storageState({ path: outPath });
  console.log(`Saved ${args.role} auth state: ${outPath}`);
} finally {
  await browser.close();
}
