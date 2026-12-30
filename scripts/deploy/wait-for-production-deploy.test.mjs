import { describe, expect, test } from 'bun:test';

import { waitForProductionDeploy } from './wait-for-production-deploy.mjs';

const REPO = 'sprmke/kame-space';
const SHA = '9231cf79690a8b783a703048fb5c991fecd7246c';

/**
 * Fake GitHub API. `rounds` is one entry per poll: the deployments list and the
 * newest-first statuses per deployment id that the API returns on that poll.
 */
function fakeGitHub(rounds) {
  let poll = -1;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const path = new URL(url).pathname;
    if (path.endsWith('/deployments')) {
      poll = Math.min(poll + 1, rounds.length - 1);
      const round = rounds[poll];
      if (round.status) return new Response('{}', { status: round.status });
      return Response.json(round.deployments);
    }
    const id = Number(path.split('/').at(-2));
    return Response.json(rounds[poll].statuses[id] ?? []);
  };
  return { fetchImpl, calls };
}

function clock() {
  let now = 0;
  const slept = [];
  return {
    now: () => now,
    sleep: async (ms) => {
      slept.push(ms);
      now += ms;
    },
    slept,
  };
}

const production = (id, environment = 'Production') => ({
  id,
  sha: SHA,
  environment,
  created_at: `2026-12-06T05:${String(id).padStart(2, '0')}:00Z`,
});

function run(rounds, overrides = {}) {
  const gh = fakeGitHub(rounds);
  const c = clock();
  const logs = [];
  const promise = waitForProductionDeploy({
    repo: REPO,
    sha: SHA,
    token: 'test-token',
    timeoutMs: 15 * 60_000,
    pollMs: 15_000,
    fetchImpl: gh.fetchImpl,
    sleep: c.sleep,
    now: c.now,
    log: (line) => logs.push(line),
    ...overrides,
  });
  return { promise, gh, c, logs };
}

describe('waitForProductionDeploy', () => {
  test('a successful Production deployment of the pushed commit proceeds at once', async () => {
    const { promise, gh, c } = run([
      {
        deployments: [production(1)],
        statuses: { 1: [{ state: 'success', environment_url: 'https://x.vercel.app' }] },
      },
    ]);
    const result = await promise;
    expect(result.state).toBe('success');
    expect(result.deploymentId).toBe(1);
    expect(c.slept).toEqual([]);
    expect(gh.calls[0].url).toContain(`/repos/${REPO}/deployments?sha=${SHA}`);
    expect(gh.calls[0].init.headers.Authorization).toBe('Bearer test-token');
  });

  test('polls until the deployment appears and reports success', async () => {
    const { promise, c } = run([
      { deployments: [] },
      { deployments: [] },
      { deployments: [production(1)], statuses: { 1: [{ state: 'pending' }] } },
      { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } },
    ]);
    const result = await promise;
    expect(result.state).toBe('success');
    expect(c.slept).toEqual([15_000, 15_000, 15_000]);
  });

  test('ignores the lowercase `production` environment that the Supabase deploy job uses', async () => {
    const { promise } = run([
      {
        deployments: [production(9, 'production'), production(1)],
        statuses: { 9: [{ state: 'success' }], 1: [{ state: 'failure' }] },
      },
    ]);
    await expect(promise).rejects.toThrow(/failure/);
  });

  test('failure exits with a clear message', async () => {
    const { promise } = run([
      {
        deployments: [production(1)],
        statuses: {
          1: [{ state: 'failure', log_url: 'https://vercel.com/kame-works/kame-space/abc' }],
        },
      },
    ]);
    await expect(promise).rejects.toThrow(
      `Production deployment of ${SHA} ended in "failure": https://vercel.com/kame-works/kame-space/abc`
    );
  });

  test('error exits with a clear message', async () => {
    const { promise } = run([
      { deployments: [production(1)], statuses: { 1: [{ state: 'error' }] } },
    ]);
    await expect(promise).rejects.toThrow(/ended in "error"/);
  });

  test('uses the newest Production deployment when the commit was redeployed', async () => {
    const { promise } = run([
      {
        deployments: [production(1), production(2)],
        statuses: { 1: [{ state: 'failure' }], 2: [{ state: 'success' }] },
      },
    ]);
    expect((await promise).deploymentId).toBe(2);
  });

  test('a deployment already replaced by a newer one is reported as superseded', async () => {
    const { promise } = run([
      { deployments: [production(1)], statuses: { 1: [{ state: 'inactive' }] } },
    ]);
    expect((await promise).superseded).toBe(true);
  });

  test('a live deployment is not superseded', async () => {
    const { promise } = run([
      { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } },
    ]);
    expect((await promise).superseded).toBe(false);
  });

  test('the last sleep stops at the time limit', async () => {
    const { promise, c } = run([{ deployments: [] }], { timeoutMs: 40_000 });
    await expect(promise).rejects.toThrow(/after 40s/);
    expect(c.slept).toEqual([15_000, 15_000, 10_000]);
  });

  test('no deployment within the time limit exits non-zero', async () => {
    const { promise, c } = run([{ deployments: [] }], { timeoutMs: 60_000 });
    await expect(promise).rejects.toThrow(
      `No successful Production deployment of ${SHA} after 60s`
    );
    expect(c.now()).toBeGreaterThanOrEqual(60_000);
  });

  test('a transient API error keeps polling', async () => {
    const { promise } = run([
      { status: 502 },
      { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } },
    ]);
    expect((await promise).state).toBe('success');
  });

  test('a permission error fails fast', async () => {
    const { promise, c } = run([{ status: 403 }]);
    await expect(promise).rejects.toThrow(/403/);
    expect(c.slept).toEqual([]);
  });

  const stalled = (init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      });
    });

  test('one stalled request is cut off and retried', async () => {
    const gh = fakeGitHub([
      { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } },
    ]);
    let calls = 0;
    const { promise, c } = run([], {
      requestTimeoutMs: 5,
      fetchImpl: (url, init) => (++calls === 1 ? stalled(init) : gh.fetchImpl(url, init)),
    });
    expect((await promise).state).toBe('success');
    expect(c.slept).toEqual([15_000]);
  });

  test('requests that keep stalling end at the time limit', async () => {
    let seenSignal = null;
    const { promise } = run([], {
      timeoutMs: 30,
      pollMs: 1,
      now: Date.now,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      fetchImpl: (_url, init) => {
        seenSignal = init.signal;
        return stalled(init);
      },
    });
    await expect(promise).rejects.toThrow(/No successful Production deployment/);
    expect(seenSignal.aborted).toBe(true);
  });
});
