import { describe, expect, test } from 'bun:test';

import { chmodSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { positiveSeconds, waitForRelease } from './wait-for-production-deploy.mjs';

const SHA = '9231cf79690a8b783a703048fb5c991fecd7246c';
const OTHER_SHA = 'e181540e9000000000000000000000000000000a';
const HTML =
  '<link href="/assets/a.js"><script type="module" crossorigin src="/assets/index-1.js"></script>';

/**
 * Polls a fake kamespace.com. `rounds` is one answer per poll, the last one repeats: a commit the
 * site serves, `home-404` or `entry-404`, `offline`, or `no-entry` (a page without the script).
 */
function run(rounds, overrides = {}) {
  let poll = -1;
  let now = 0;
  const slept = [];
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    const home = new URL(url).pathname === '/';
    if (home) poll = Math.min(poll + 1, rounds.length - 1);
    const round = rounds[poll];
    if (round === 'offline') throw new TypeError('fetch failed');
    if (round === (home ? 'home-404' : 'entry-404')) return new Response('', { status: 404 });
    if (home) return new Response(round === 'no-entry' ? '<html></html>' : HTML);
    return new Response(`const release="${round}"`);
  };
  const promise = waitForRelease({
    sha: SHA,
    timeoutMs: 15 * 60_000,
    pollMs: 15_000,
    fetchImpl,
    sleep: async (ms) => {
      slept.push(ms);
      now += ms;
    },
    now: () => now,
    log: () => undefined,
    ...overrides,
  });
  return { promise, slept, urls };
}

describe('waitForRelease', () => {
  test('goes on at once when the site serves the commit, asking only the site', async () => {
    const { promise, slept, urls } = run([SHA]);
    expect(await promise).toBe('live');
    expect(slept).toEqual([]);
    expect(urls).toEqual(['https://kamespace.com/', 'https://kamespace.com/assets/index-1.js']);
  });

  test('keeps waiting through the previous build, a 404 and a network error', async () => {
    const { promise, slept } = run([
      OTHER_SHA,
      'home-404',
      'entry-404',
      'offline',
      'no-entry',
      SHA,
    ]);
    expect(await promise).toBe('live');
    expect(slept).toEqual(Array(5).fill(15_000));
  });

  test('ends at the time limit and says whether another build was served', async () => {
    const other = run([OTHER_SHA], { timeoutMs: 40_000 });
    expect(await other.promise).toBe('other');
    expect(other.slept).toEqual([15_000, 15_000, 10_000]);
    for (const answer of ['home-404', 'entry-404', 'offline', 'no-entry']) {
      expect(await run([OTHER_SHA, answer], { timeoutMs: 40_000 }).promise).toBe('unreadable');
    }
  });

  const stalled = (init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => reject(new Error('aborted')));
    });

  test('a stalled request is cut off and the time limit holds', async () => {
    let seenSignal = null;
    const { promise } = run([], {
      timeoutMs: 30,
      pollMs: 1,
      requestTimeoutMs: 5,
      now: Date.now,
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      fetchImpl: (_url, init) => {
        seenSignal = init.signal;
        return stalled(init);
      },
    });
    expect(await promise).toBe('unreadable');
    expect(seenSignal.aborted).toBe(true);
  });
});

describe('the built entry script', () => {
  async function guard(script) {
    const dist = mkdtempSync(join(tmpdir(), 'dist-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), HTML);
    writeFileSync(join(dist, 'assets/index-1.js'), script);
    return Bun.spawn(
      ['node', new URL('./assert-release-in-entry.mjs', import.meta.url).pathname, dist],
      { env: { PATH: process.env.PATH, GITHUB_SHA: SHA }, stdout: 'ignore', stderr: 'ignore' }
    ).exited;
  }

  test('the build fails when the commit ID is no longer in it', async () => {
    expect(await guard(`const release="${SHA}"`)).toBe(0);
    expect(await guard('const release=window.release')).toBe(1);
  });

  test('CI checks it on the real build', () => {
    const ci = Bun.YAML.parse(
      readFileSync(new URL('../../.github/workflows/ci.yml', import.meta.url), 'utf8')
    );
    const steps = ci.jobs['build-and-budgets'].steps.map((step) => step.run ?? '');
    const build = steps.indexOf('bun run build');
    expect(build).toBeGreaterThan(-1);
    expect(steps.indexOf('node scripts/deploy/assert-release-in-entry.mjs')).toBeGreaterThan(build);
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
   * answer from `live` (one word per confirmation: live, other or error) and `checks`
   * (exit codes of the probe or crawl).
   */
  async function runStep(job, name, { live, checks, sha = SHA }) {
    const dir = mkdtempSync(join(tmpdir(), 'web-probe-'));
    live.forEach((answer, i) => writeFileSync(join(dir, `live.${i}`), `${answer}\n`));
    checks.forEach((answer, i) => writeFileSync(join(dir, `checks.${i}`), `${answer}\n`));
    writeFileSync(join(dir, 'calls'), '');
    const fake = `#!/bin/bash
next() { # only shell builtins, so eight attempts stay fast on a busy machine
  local n=0
  while [ -e "${dir}/$1.$n.used" ]; do n=$((n + 1)); done
  : > "${dir}/$1.$n.used"
  read -r answer < "${dir}/$1.$n"
}
if [[ "$1" == *wait-for-production-deploy.mjs ]]; then
  echo confirm >> "${dir}/calls"
  next live
  [ "$answer" = error ] && exit 1
  [ "$answer" = other ] && exit 3
  exit 0
fi
echo check >> "${dir}/calls"
next checks
exit "$answer"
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
      stdout: 'pipe',
      stderr: 'ignore',
    });
    const output = await new Response(proc.stdout).text();
    const code = await proc.exited;
    return {
      code,
      notice: /^::notice::.*superseded/m.test(output),
      calls: readFileSync(join(dir, 'calls'), 'utf8').trim().split('\n'),
    };
  }
  const probe = (answers) => runStep('probe', 'Probe kamespace.com', answers);
  const crawl = (answers) => runStep('seo-audit', 'Crawl audit kamespace.com', answers);

  test('a probe passes only when the release was live before and after it', async () => {
    expect(await probe({ live: ['live', 'live'], checks: [0] })).toEqual({
      code: 0,
      notice: false,
      calls: ['confirm', 'check', 'confirm'],
    });
    expect(await probe({ live: ['live', 'error', 'live', 'live'], checks: [0, 0] })).toEqual({
      code: 0,
      notice: false,
      calls: ['confirm', 'check', 'confirm', 'confirm', 'check', 'confirm'],
    });
  });

  test('ends as superseded with a notice when the site moved to another commit during an attempt', async () => {
    expect(await probe({ live: ['live', 'other'], checks: [1] })).toEqual({
      code: 0,
      notice: true,
      calls: ['confirm', 'check', 'confirm'],
    });
  });

  test('never passes on a probe it could not tie to this release', async () => {
    const { code, calls } = await probe({ live: Array(8).fill('error'), checks: [0] });
    expect(code).toBe(1);
    expect(calls).toEqual(Array(8).fill('confirm'));
  });

  test.each([
    [0, 'live', 0],
    [3, 'live', 3],
    [0, 'error', 1],
    [3, 'other', 0],
  ])(
    'a crawl that exits %i and then finds the site %s ends with %i',
    async (check, after, code) => {
      expect((await crawl({ live: ['live', after], checks: [check] })).code).toBe(code);
    }
  );

  test('manual and weekly runs check whatever is live', async () => {
    const run = { live: [], checks: [0], sha: '' };
    expect(await probe(run)).toEqual({ code: 0, notice: false, calls: ['check'] });
    expect(await crawl(run)).toEqual({ code: 0, notice: false, calls: ['check'] });
  });

  test.each(['probe', 'seo-audit'])('%s fails when the release never goes live', async (job) => {
    for (const answer of ['other', 'error']) {
      const { code } = await runStep(job, 'Wait for the production deploy', {
        live: [answer],
        checks: [],
      });
      expect(code).toBe(1);
    }
  });

  test('needs no access to GitHub deployments', () => {
    expect(workflow.permissions).toEqual({ contents: 'read' });
  });

  test('uploads only the report this run wrote', () => {
    const steps = workflow.jobs['seo-audit'].steps;
    const upload = steps.find((s) => s.name === 'Upload the report');
    const crawlStep = steps.find((s) => s.name === 'Crawl audit kamespace.com');
    expect(upload.with.path).not.toContain('docs/');
    expect(crawlStep.run).toContain('--out');
  });
});
