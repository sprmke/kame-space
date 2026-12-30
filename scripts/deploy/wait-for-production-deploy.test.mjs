import { describe, expect, test } from 'bun:test';

import { chmodSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { positiveSeconds, waitForProductionDeploy } from './wait-for-production-deploy.mjs';

const REPO = 'sprmke/kame-space';
const SHA = '9231cf79690a8b783a703048fb5c991fecd7246c';
const NEWER_SHA = 'e181540e9000000000000000000000000000000a';
const OLDER_SHA = '5d315623b000000000000000000000000000000b';

/**
 * Fake GitHub API. `rounds` is one entry per poll: the deployments list and the
 * newest-first statuses per deployment id that the API returns on that poll. `others` holds
 * other commits' deployments, which only the list by environment returns. `live` is the commit
 * whose build kamespace.com serves (default: the pushed one).
 */
function fakeGitHub(rounds) {
  let poll = -1;
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    const { hostname, pathname: path } = new URL(url);
    if (hostname === 'kamespace.com') {
      if (init?.headers?.Authorization) throw new Error('the GitHub token went to the site');
      return new Response(
        path === '/'
          ? '<link href="/assets/a.js"><script type="module" crossorigin src="/assets/index-1.js"></script>'
          : `const release="${path === '/assets/index-1.js' ? (rounds[poll].live ?? SHA) : ''}"`
      );
    }
    if (path.includes('/compare/')) {
      return Response.json({ status: path.endsWith(NEWER_SHA) ? 'ahead' : 'behind' });
    }
    if (path.endsWith('/deployments') && !new URL(url).searchParams.has('sha')) {
      const { deployments = [], others = [] } = rounds[Math.max(poll, 0)];
      return Response.json([...others, ...deployments]);
    }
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

const production = (id, environment = 'Production', sha = SHA) => ({
  id,
  sha,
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

  test('inactive with no replacement is not a reason to skip the checks', async () => {
    const statuses = { 1: [{ state: 'inactive' }] };
    const { promise } = run([{ deployments: [production(1)], statuses }]);
    expect((await promise).superseded).toBe(false);

    const gone = run([{ deployments: [production(1)], statuses, live: OLDER_SHA }]);
    await expect(gone.promise).rejects.toThrow(/kamespace.com does not serve/);
  });

  test('waits until the site itself serves the release', async () => {
    const round = { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } };
    const { promise, c } = run([{ ...round, live: OLDER_SHA }, round]);
    expect((await promise).superseded).toBe(false);
    expect(c.slept).toEqual([15_000]);
  });

  test('a failed redeploy of an older commit does not hide the live later release', async () => {
    const { promise } = run([
      {
        deployments: [],
        others: [production(3, 'Production', OLDER_SHA), production(2, 'Production', NEWER_SHA)],
        statuses: { 3: [{ state: 'failure' }], 2: [{ state: 'success' }] },
      },
    ]);
    expect((await promise).superseded).toBe(true);
  });

  test('a live deployment is not superseded', async () => {
    const { promise } = run([
      { deployments: [production(1)], statuses: { 1: [{ state: 'success' }] } },
    ]);
    expect((await promise).superseded).toBe(false);
  });

  // Vercel leaves a replaced deployment at `success`; nothing marks it `inactive`.
  test('a successful deployment is superseded once a newer release is live', async () => {
    const { promise } = run([
      {
        deployments: [production(1)],
        others: [production(3, 'Production', NEWER_SHA)],
        statuses: { 1: [{ state: 'success' }], 3: [{ state: 'success' }] },
      },
    ]);
    expect((await promise).superseded).toBe(true);
  });

  test('a newer release that failed or is not Production does not supersede', async () => {
    const { promise } = run([
      {
        deployments: [production(2)],
        others: [
          production(9, 'production', NEWER_SHA),
          production(8, 'Production', NEWER_SHA),
          production(1, 'Production', OLDER_SHA),
        ],
        statuses: {
          9: [{ state: 'success' }],
          8: [{ state: 'failure' }],
          2: [{ state: 'success' }],
          1: [{ state: 'success' }],
        },
      },
    ]);
    expect((await promise).superseded).toBe(false);
  });

  test('a commit Vercel never built is superseded when a later commit is live', async () => {
    const older = production(1, 'Production', OLDER_SHA);
    const { promise, c } = run([
      { deployments: [], others: [older], statuses: { 1: [{ state: 'success' }] } },
      {
        deployments: [],
        others: [older, production(2, 'Production', NEWER_SHA)],
        statuses: { 1: [{ state: 'success' }], 2: [{ state: 'success' }] },
      },
    ]);
    expect((await promise).superseded).toBe(true);
    expect(c.slept).toEqual([15_000]);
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

describe('positiveSeconds', () => {
  test('uses the default when unset and rejects anything that is not a positive number', () => {
    expect(positiveSeconds('WAIT_POLL_SECONDS', undefined, 15)).toBe(15);
    expect(positiveSeconds('WAIT_POLL_SECONDS', '20', 15)).toBe(20);
    for (const raw of ['abc', '15m', '0', '-5', 'Infinity']) {
      expect(() => positiveSeconds('WAIT_POLL_SECONDS', raw, 15)).toThrow(/WAIT_POLL_SECONDS/);
    }
  });
});

describe('web-probe.yml', () => {
  const workflow = Bun.YAML.parse(
    readFileSync(new URL('../../.github/workflows/web-probe.yml', import.meta.url), 'utf8')
  );

  test('a second release does not cancel the checks of the first', () => {
    expect(workflow.concurrency.group).toBe(
      "web-probe-${{ github.event_name == 'push' && github.sha || 'live' }}"
    );
  });

  /**
   * Runs a step of the real workflow in bash. The fake `node` and `bun` log each call and
   * answer from `live` (one word per confirmation: live, superseded or error) and `checks`
   * (exit codes of the probe or crawl).
   */
  async function runStep(job, name, { live, checks, sha = SHA }) {
    const dir = mkdtempSync(join(tmpdir(), 'web-probe-'));
    writeFileSync(join(dir, 'live'), `${live.join('\n')}\n`);
    writeFileSync(join(dir, 'checks'), `${checks.join('\n')}\n`);
    writeFileSync(join(dir, 'calls'), '');
    const fake = `#!/bin/bash
next() { head -n 1 "${dir}/$1"; sed 1d "${dir}/$1" > "${dir}/$1.rest"; mv "${dir}/$1.rest" "${dir}/$1"; }
if [[ "$1" == *wait-for-production-deploy.mjs ]]; then
  echo confirm >> "${dir}/calls"
  answer=$(next live)
  [ "$answer" = error ] && exit 1
  [ "$answer" = superseded ] && echo superseded=true >> "$GITHUB_OUTPUT" || echo superseded=false >> "$GITHUB_OUTPUT"
  exit 0
fi
echo check >> "${dir}/calls"
exit "$(next checks)"
`;
    for (const [file, body] of [
      ['node', fake],
      ['bun', fake],
      ['sleep', '#!/bin/bash\n'],
    ]) {
      writeFileSync(join(dir, file), body);
      chmodSync(join(dir, file), 0o755);
    }
    const step = workflow.jobs[job].steps.find((s) => s.name === name);
    const proc = Bun.spawn(['bash', '-e', '-c', step.run], {
      cwd: new URL('../..', import.meta.url).pathname,
      env: { PATH: `${dir}:/usr/bin:/bin`, RUNNER_TEMP: dir, DEPLOY_SHA: sha },
      stdout: 'ignore',
      stderr: 'ignore',
    });
    const code = await proc.exited;
    return { code, calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n') };
  }
  const probe = (answers) => runStep('probe', 'Probe kamespace.com', answers);
  const crawl = (answers) => runStep('seo-audit', 'Crawl audit kamespace.com', answers);

  test('a probe passes only when the release was live before and after it', async () => {
    expect(await probe({ live: ['live', 'live'], checks: [0] })).toEqual({
      code: 0,
      calls: ['confirm', 'check', 'confirm'],
    });
    expect(await probe({ live: ['live', 'error', 'live', 'live'], checks: [0, 0] })).toEqual({
      code: 0,
      calls: ['confirm', 'check', 'confirm', 'confirm', 'check', 'confirm'],
    });
  });

  test('stops without a verdict when a newer release went live during an attempt', async () => {
    expect(await probe({ live: ['live', 'superseded'], checks: [1] })).toEqual({
      code: 0,
      calls: ['confirm', 'check', 'confirm'],
    });
  });

  test('never passes on a probe it could not tie to this release', async () => {
    const { code, calls } = await probe({ live: Array(8).fill('error'), checks: [0] });
    expect(code).toBe(1);
    expect(calls).toEqual(Array(8).fill('confirm'));
  });

  test('the crawl result counts only when the release was live before and after it', async () => {
    expect((await crawl({ live: ['live', 'live'], checks: [0] })).code).toBe(0);
    expect((await crawl({ live: ['live', 'live'], checks: [3] })).code).toBe(3);
    expect((await crawl({ live: ['live', 'error'], checks: [0] })).code).toBe(1);
    expect((await crawl({ live: ['live', 'superseded'], checks: [3] })).code).toBe(0);
  });

  test('manual and weekly runs check whatever is live', async () => {
    const run = { live: [], checks: [0], sha: '' };
    expect(await probe(run)).toEqual({ code: 0, calls: ['check'] });
    expect(await crawl(run)).toEqual({ code: 0, calls: ['check'] });
  });

  test('uploads only the report this run wrote', () => {
    const steps = workflow.jobs['seo-audit'].steps;
    const upload = steps.find((s) => s.name === 'Upload the report');
    const crawlStep = steps.find((s) => s.name === 'Crawl audit kamespace.com');
    expect(upload.with.path).not.toContain('docs/');
    expect(crawlStep.run).toContain('--out');
  });
});
