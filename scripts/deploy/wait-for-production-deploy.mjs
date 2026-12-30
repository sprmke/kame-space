#!/usr/bin/env node
// Waits until Vercel's Production deployment of one commit is live, using the GitHub
// deployments that Vercel's Git integration posts. No Vercel token needed.
//
// Observed on this repo (Dec 2026): Vercel names the environment exactly `Production` and
// creates the GitHub deployment only when the build finishes, with one `success` or
// `failure` status. The Supabase deploy job uses a lowercase `production` environment for
// `develop`, so the match is exact and case-sensitive. Until the deployment exists the
// commit is still building, so "no deployment yet" means keep waiting. A deployment that a
// newer release replaced keeps its `success` status, so "is it still the live one" is read
// from the newest successful Production deployment and from the commit the site itself serves.
//
// Usage (CI): GITHUB_TOKEN=… GITHUB_REPOSITORY=owner/repo DEPLOY_SHA=<sha> \
//   node scripts/deploy/wait-for-production-deploy.mjs
// Optional: DEPLOY_ENVIRONMENT (default Production), WAIT_TIMEOUT_SECONDS (default 900),
// WAIT_POLL_SECONDS (default 15), SITE_URL (default https://kamespace.com). Writes `superseded=true|false` to GITHUB_OUTPUT.

import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com';
const DONE_OK = new Set(['success', 'inactive']);
const DONE_BAD = new Set(['failure', 'error']);

class ApiError extends Error {
  constructor(status, url) {
    super(`HTTP ${status} for ${url}`);
    this.status = status;
  }
}

class RequestTimeout extends Error {}

async function getText(fetchImpl, url, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(1, timeoutMs));
  try {
    const res = await fetchImpl(url, { headers, signal: controller.signal });
    if (!res.ok) throw new ApiError(res.status, url);
    // Reading the body is covered by the same abort signal, so a stalled body is cut off too.
    return await res.text();
  } catch (err) {
    if (err && typeof err === 'object' && err.name === 'AbortError') {
      throw new RequestTimeout(`Request timed out for ${url}`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function getJson(fetchImpl, token, url, timeoutMs) {
  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
  return JSON.parse(await getText(fetchImpl, url, headers, timeoutMs));
}

const transient = (err) =>
  err instanceof RequestTimeout ||
  (err instanceof ApiError && (err.status >= 500 || err.status === 429));

export function positiveSeconds(name, raw, fallback) {
  const value = Number(raw || fallback);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive number of seconds, got "${raw}".`);
  }
  return value;
}

/**
 * Resolves with `{ state, superseded, deploymentId, url }` once the newest deployment of `sha`
 * in `environment` reports success and `siteUrl` serves that commit. `superseded: true` means the live site is another, newer
 * release. Rejects when it reports failure or error, when the API refuses the token, or when
 * `timeoutMs` passes.
 */
export async function waitForProductionDeploy({
  repo,
  sha,
  token,
  environment = 'Production',
  siteUrl = 'https://kamespace.com',
  timeoutMs = 15 * 60_000,
  pollMs = 15_000,
  requestTimeoutMs = 30_000,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = Date.now,
  log = console.log,
}) {
  const deadline = now() + timeoutMs;
  const listUrl = `${API}/repos/${repo}/deployments?sha=${sha}&per_page=100`;
  const requestLimit = () => Math.min(requestTimeoutMs, deadline - now());
  let deployed = false;
  const timeoutError = () =>
    new Error(
      deployed
        ? `${siteUrl} does not serve ${sha}, although its ${environment} deployment succeeded. ` +
            'Check the Vercel dashboard for a rollback or a stuck promotion.'
        : `No successful ${environment} deployment of ${sha} after ${Math.round(timeoutMs / 1000)}s. ` +
            'Check the Vercel dashboard for a stuck or skipped build.'
    );

  const latestStatus = async (id) => {
    const statusesUrl = `${API}/repos/${repo}/deployments/${id}/statuses?per_page=1`;
    const [status] = await getJson(fetchImpl, token, statusesUrl, requestLimit());
    return status;
  };

  const isAhead = async (other) => {
    const compareUrl = `${API}/repos/${repo}/compare/${sha}...${other}`;
    try {
      return (await getJson(fetchImpl, token, compareUrl, requestLimit())).status === 'ahead';
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return false; // commit no longer exists
      throw err;
    }
  };

  /**
   * The newest successful deployment, when it is another commit that replaced this one. Without
   * a deployment of its own (`ownId` undefined: still building, or skipped by Vercel because a
   * later commit was queued), only a later commit counts.
   */
  const findReplacement = async (ownId) => {
    const url = `${API}/repos/${repo}/deployments?environment=${environment}&per_page=100`;
    const newestFirst = (await getJson(fetchImpl, token, url, requestLimit()))
      .filter((d) => d.environment === environment)
      .sort((a, b) => b.id - a.id);
    for (const deployment of newestFirst) {
      if (deployment.sha === sha) return null;
      if (ownId !== undefined && deployment.id < ownId) return null;
      if ((await latestStatus(deployment.id))?.state !== 'success') continue;
      return ownId !== undefined || (await isAhead(deployment.sha)) ? deployment : null;
    }
    return null;
  };

  /** Every build carries its commit in the entry script (`VITE_APP_VERSION`). */
  const siteServesRelease = async () => {
    const html = await getText(fetchImpl, `${siteUrl}/`, {}, requestLimit());
    const entry = html.match(/<script[^>]*type="module"[^>]*src="([^"]+)"/)?.[1];
    if (!entry) return false;
    const script = await getText(fetchImpl, new URL(entry, siteUrl).href, {}, requestLimit());
    return script.includes(sha);
  };

  const supersededBy = (other) => {
    log(`${environment} is now ${other.sha} (deployment ${other.id}), not ${sha}.`);
    return { state: 'superseded', superseded: true, deploymentId: other.id, url: null };
  };

  for (;;) {
    if (now() >= deadline) throw timeoutError();
    try {
      const deployments = (await getJson(fetchImpl, token, listUrl, requestLimit()))
        .filter((d) => d.environment === environment)
        .sort((a, b) => b.id - a.id);
      const latest = deployments[0];
      if (!latest) {
        const replacement = await findReplacement();
        if (replacement) return supersededBy(replacement);
        log(`No ${environment} deployment of ${sha} yet; Vercel is still building.`);
      } else {
        const status = await latestStatus(latest.id);
        const state = status?.state ?? 'pending';
        const link = status?.log_url || status?.target_url || status?.environment_url || '';
        if (DONE_OK.has(state)) {
          const replacement = await findReplacement(latest.id);
          if (replacement) return supersededBy(replacement);
          deployed = true;
          if (await siteServesRelease()) {
            log(`${siteUrl} serves ${sha} (deployment ${latest.id}). ${link}`.trim());
            return {
              state,
              superseded: false,
              deploymentId: latest.id,
              url: status?.environment_url ?? null,
            };
          }
          log(`${siteUrl} does not serve ${sha} yet; waiting.`);
        } else if (DONE_BAD.has(state)) {
          throw new Error(
            `${environment} deployment of ${sha} ended in "${state}"${link ? `: ${link}` : ''}`
          );
        } else {
          log(`${environment} deployment ${latest.id} of ${sha} is ${state}; waiting.`);
        }
      }
    } catch (err) {
      if (!transient(err)) throw err;
      log(`${err.message}; retrying.`);
    }

    await sleep(Math.max(0, Math.min(pollMs, deadline - now())));
  }
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, DEPLOY_SHA } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY || !DEPLOY_SHA) {
    console.error('GITHUB_TOKEN, GITHUB_REPOSITORY and DEPLOY_SHA are required.');
    process.exit(2);
  }
  try {
    const { superseded } = await waitForProductionDeploy({
      repo: GITHUB_REPOSITORY,
      sha: DEPLOY_SHA,
      token: GITHUB_TOKEN,
      environment: process.env.DEPLOY_ENVIRONMENT || 'Production',
      siteUrl: process.env.SITE_URL || 'https://kamespace.com',
      timeoutMs:
        positiveSeconds('WAIT_TIMEOUT_SECONDS', process.env.WAIT_TIMEOUT_SECONDS, 900) * 1000,
      pollMs: positiveSeconds('WAIT_POLL_SECONDS', process.env.WAIT_POLL_SECONDS, 15) * 1000,
    });
    if (superseded) {
      console.log('::notice::A newer release replaced this one; its own run checks the live site.');
    }
    if (process.env.GITHUB_OUTPUT) {
      appendFileSync(process.env.GITHUB_OUTPUT, `superseded=${superseded}\n`);
    }
  } catch (err) {
    console.error(`::error::${err.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
