#!/usr/bin/env node
// Waits until Vercel's Production deployment of one commit is live, using the GitHub
// deployments that Vercel's Git integration posts. No Vercel token needed.
//
// Observed on this repo (Dec 2026): Vercel names the environment exactly `Production` and
// creates the GitHub deployment only when the build finishes, with one `success` or
// `failure` status. The Supabase deploy job uses a lowercase `production` environment for
// `develop`, so the match is exact and case-sensitive. Until the deployment exists the
// commit is still building, so "no deployment yet" means keep waiting.
//
// Usage (CI): GITHUB_TOKEN=… GITHUB_REPOSITORY=owner/repo DEPLOY_SHA=<sha> \
//   node scripts/deploy/wait-for-production-deploy.mjs
// Optional: DEPLOY_ENVIRONMENT (default Production), WAIT_TIMEOUT_SECONDS (default 900),
// WAIT_POLL_SECONDS (default 15).

import { pathToFileURL } from 'node:url';

const API = 'https://api.github.com';
const DONE_OK = new Set(['success', 'inactive']);
const DONE_BAD = new Set(['failure', 'error']);

class ApiError extends Error {
  constructor(status, url) {
    super(`GitHub API ${status} for ${url}`);
    this.status = status;
  }
}

async function getJson(fetchImpl, token, url, { deadline, now } = {}) {
  const remaining = deadline === undefined ? undefined : deadline - now();
  if (remaining !== undefined && remaining <= 0) {
    throw new Error(`Deadline passed before requesting ${url}`);
  }

  const controller = new AbortController();
  const timer =
    remaining === undefined ? null : setTimeout(() => controller.abort(), Math.max(1, remaining));
  try {
    const res = await fetchImpl(url, {
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        'X-GitHub-Api-Version': '2022-11-28',
      },
      signal: controller.signal,
    });
    if (!res.ok) throw new ApiError(res.status, url);
    // Reading the body is covered by the same abort signal, so a stalled body is cut off too.
    const text = await res.text();
    return JSON.parse(text);
  } catch (err) {
    if (err && typeof err === 'object' && err.name === 'AbortError') {
      throw new Error(`GitHub API request timed out for ${url}`);
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const transient = (err) => err instanceof ApiError && (err.status >= 500 || err.status === 429);

/**
 * Resolves with `{ state, deploymentId, url }` once the newest deployment of `sha` in
 * `environment` reports success. Rejects when it reports failure or error, when the API
 * refuses the token, or when `timeoutMs` passes.
 */
export async function waitForProductionDeploy({
  repo,
  sha,
  token,
  environment = 'Production',
  timeoutMs = 15 * 60_000,
  pollMs = 15_000,
  fetchImpl = fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  now = Date.now,
  log = console.log,
}) {
  const deadline = now() + timeoutMs;
  const listUrl = `${API}/repos/${repo}/deployments?sha=${sha}&per_page=100`;
  const timeoutError = () =>
    new Error(
      `No successful ${environment} deployment of ${sha} after ${Math.round(timeoutMs / 1000)}s. ` +
        'Check the Vercel dashboard for a stuck or skipped build.'
    );

  for (;;) {
    if (now() >= deadline) throw timeoutError();
    try {
      const deployments = (await getJson(fetchImpl, token, listUrl, { deadline, now }))
        .filter((d) => d.environment === environment)
        .sort((a, b) => b.id - a.id);
      const latest = deployments[0];
      if (!latest) {
        log(`No ${environment} deployment of ${sha} yet; Vercel is still building.`);
      } else {
        const statusesUrl = `${API}/repos/${repo}/deployments/${latest.id}/statuses?per_page=1`;
        const [status] = await getJson(fetchImpl, token, statusesUrl, { deadline, now });
        const state = status?.state ?? 'pending';
        const link = status?.log_url || status?.target_url || status?.environment_url || '';
        if (DONE_OK.has(state)) {
          // `inactive` means a newer Production deployment already replaced this one.
          log(`${environment} deployment ${latest.id} of ${sha} is ${state}. ${link}`.trim());
          return { state, deploymentId: latest.id, url: status?.environment_url ?? null };
        }
        if (DONE_BAD.has(state)) {
          throw new Error(
            `${environment} deployment of ${sha} ended in "${state}"${link ? `: ${link}` : ''}`
          );
        }
        log(`${environment} deployment ${latest.id} of ${sha} is ${state}; waiting.`);
      }
    } catch (err) {
      if (!transient(err)) throw err;
      log(`${err.message}; retrying.`);
    }

    await sleep(pollMs);
  }
}

async function main() {
  const { GITHUB_TOKEN, GITHUB_REPOSITORY, DEPLOY_SHA } = process.env;
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY || !DEPLOY_SHA) {
    console.error('GITHUB_TOKEN, GITHUB_REPOSITORY and DEPLOY_SHA are required.');
    process.exit(2);
  }
  try {
    await waitForProductionDeploy({
      repo: GITHUB_REPOSITORY,
      sha: DEPLOY_SHA,
      token: GITHUB_TOKEN,
      environment: process.env.DEPLOY_ENVIRONMENT || 'Production',
      timeoutMs: Number(process.env.WAIT_TIMEOUT_SECONDS || 900) * 1000,
      pollMs: Number(process.env.WAIT_POLL_SECONDS || 15) * 1000,
    });
  } catch (err) {
    console.error(`::error::${err.message}`);
    process.exit(1);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main();
}
