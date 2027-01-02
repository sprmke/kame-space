#!/usr/bin/env node
// Waits until kamespace.com serves the build of one commit. The site itself is the only signal:
// every build carries its commit ID in the entry script (`VITE_APP_VERSION`), and
// `assert-release-in-entry.mjs` guards that in CI. Until the commit shows up, an older build, a
// 404 or a network error all mean "keep waiting", so a failed Vercel build ends as a timeout.
//
// Usage: DEPLOY_SHA=<sha> node scripts/deploy/wait-for-production-deploy.mjs
// Optional: WAIT_TIMEOUT_SECONDS (default 900), WAIT_POLL_SECONDS (default 15),
// SITE_URL (default https://kamespace.com).
// Exit code: 0 the commit is live, 3 the site serves another build, 1 the site cannot be read.

import { pathToFileURL } from 'node:url';

const EXIT_CODE = { live: 0, unreadable: 1, other: 3 };

export function positiveSeconds(name, raw, fallback) {
  const value = Number(raw || fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number of seconds, got "${raw}".`);
  }
  return value;
}

/** Whether a build carries `sha`. `readText` returns the text of one path of that build. */
export async function buildHasCommit(readText, sha) {
  const html = await readText('/');
  const entry = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1];
  if (!entry) throw new Error('The page has no entry script.');
  return (await readText(entry)).includes(sha);
}

/**
 * Resolves with `live` as soon as `siteUrl` serves `sha`. After `timeoutMs` it resolves with the
 * last answer: `other` (another build) or `unreadable`.
 */
export async function waitForRelease({
  sha,
  siteUrl = 'https://kamespace.com',
  timeoutMs,
  pollMs,
  requestTimeoutMs = 30_000,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = Date.now,
  log = console.log,
}) {
  const deadline = now() + timeoutMs;
  const readText = async (path) => {
    const url = new URL(path, siteUrl).href;
    const limit = Math.max(1, Math.min(requestTimeoutMs, deadline - now()));
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(limit) });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return res.text();
  };

  let answer = 'unreadable';
  while (now() < deadline) {
    try {
      answer = (await buildHasCommit(readText, sha)) ? 'live' : 'other';
      log(`${siteUrl} serves ${answer === 'live' ? sha : `another build, not ${sha}`}.`);
    } catch (err) {
      answer = 'unreadable';
      log(`Could not read ${siteUrl}: ${err.message}`);
    }
    if (answer === 'live') break;
    await sleep(Math.max(0, Math.min(pollMs, deadline - now())));
  }
  return answer;
}

async function main() {
  const { DEPLOY_SHA, SITE_URL, WAIT_TIMEOUT_SECONDS, WAIT_POLL_SECONDS } = process.env;
  if (!DEPLOY_SHA) throw new Error('DEPLOY_SHA is required.');
  const answer = await waitForRelease({
    sha: DEPLOY_SHA,
    siteUrl: SITE_URL || undefined,
    timeoutMs: positiveSeconds('WAIT_TIMEOUT_SECONDS', WAIT_TIMEOUT_SECONDS, 900) * 1000,
    pollMs: positiveSeconds('WAIT_POLL_SECONDS', WAIT_POLL_SECONDS, 15) * 1000,
  });
  process.exitCode = EXIT_CODE[answer];
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
