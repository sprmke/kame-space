import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  COMMANDS,
  SEED_PASSWORD,
  UsageError,
  apiTargetsLocal,
  claimFile,
  claimLive,
  claimOf,
  consoleEntries,
  evidenceFile,
  insideDir,
  isLocalUrl,
  isTouch,
  nthWithin,
  onUi,
  parseArgs,
  parseServedEnv,
  redact,
  upConflict,
  prEvidenceDir,
  sameOrigin,
  VIEWPORTS,
  uiOwned,
  viewportHeight,
} from './control.mjs';

const CLI = fileURLToPath(new URL('./control.mjs', import.meta.url));

describe('parseArgs', () => {
  test('no arguments or --help anywhere means help', () => {
    expect(parseArgs([]).command).toBe('help');
    expect(parseArgs(['click', '--help']).command).toBe('help');
    expect(parseArgs(['-h']).command).toBe('help');
  });

  test('maps positionals to named args', () => {
    expect(parseArgs(['click', 'button', 'Sign in'])).toEqual({
      command: 'click',
      args: { role: 'button', name: 'Sign in' },
      flags: {},
    });
    expect(parseArgs(['login', 'owner']).args).toEqual({ user: 'owner' });
  });

  test('reads boolean, number and string flags in both spellings', () => {
    expect(
      parseArgs(['screenshot', 'out.png', '--full', '--width', '375', '--name=home']).flags
    ).toEqual({
      full: true,
      width: 375,
      name: 'home',
    });
    expect(parseArgs(['click', 'link', 'Bookings', '--nth=1', '--exact']).flags).toEqual({
      nth: 1,
      exact: true,
    });
  });

  test('-- ends the flags, so values may look like flags', () => {
    expect(parseArgs(['fill', '--', 'Notes', '-h']).args).toEqual({ label: 'Notes', text: '-h' });
    expect(parseArgs(['fill', '--exact', '--', 'Notes', '--help']).args).toEqual({
      label: 'Notes',
      text: '--help',
    });
  });

  test('a flag value is never read as help', () => {
    expect(parseArgs(['screenshot', '--name', '-h']).flags).toEqual({ name: '-h' });
  });

  test('optional positional may be left out', () => {
    expect(parseArgs(['screenshot', '--pr', '730']).args).toEqual({});
  });

  test('rejects what it cannot run', () => {
    expect(() => parseArgs(['deploy'])).toThrow(UsageError);
    expect(() => parseArgs(['click', 'button'])).toThrow(/needs <role> <name>/);
    expect(() => parseArgs(['open', '/a', '/b'])).toThrow(/at most 1/);
    expect(() => parseArgs(['open', '/', '--force'])).toThrow(/no --force flag/);
    expect(() => parseArgs(['open', '/', '--width', 'wide'])).toThrow(/whole number/);
    expect(() => parseArgs(['open', '/', '--width'])).toThrow(/needs a value/);
    expect(() => parseArgs(['up', '--fresh=yes'])).toThrow(/takes no value/);
  });

  test('every subcommand the skill documents exists', () => {
    for (const name of [
      'up',
      'doctor',
      'open',
      'snapshot',
      'screenshot',
      'click',
      'fill',
      'press',
      'wait-settle',
      'console',
      'login',
      'down',
    ]) {
      expect(COMMANDS[name]).toBeDefined();
    }
  });
});

describe('local-only guards', () => {
  test('isLocalUrl accepts only loopback http', () => {
    expect(isLocalUrl('http://127.0.0.1:54321/functions/v1')).toBe(true);
    expect(isLocalUrl('http://localhost:54321')).toBe(true);
    expect(isLocalUrl('https://abcd.supabase.co/functions/v1')).toBe(false);
    expect(isLocalUrl('http://127.0.0.1.example.com/')).toBe(false);
    expect(isLocalUrl('')).toBe(false);
    expect(isLocalUrl(undefined)).toBe(false);
  });

  test('apiTargetsLocal needs a local Supabase URL and no hosted API', () => {
    const local = 'http://127.0.0.1:54321/functions/v1';
    expect(apiTargetsLocal({ VITE_SUPABASE_URL: local, VITE_API_URL: local })).toBe(true);
    expect(
      apiTargetsLocal({ VITE_SUPABASE_URL: local, VITE_API_URL: 'https://x.supabase.co' })
    ).toBe(false);
    expect(apiTargetsLocal({ VITE_API_URL: local })).toBe(false);
    expect(apiTargetsLocal(null)).toBe(false);
  });

  test('parseServedEnv reads the env Vite dev injects at the top of a module', () => {
    const served = [
      'import.meta.env = {"BASE_URL": "/", "DEV": true, "MODE": "development", "PROD": false, "SSR": false, "VITE_SUPABASE_URL": "http://127.0.0.1:54321/functions/v1", "VITE_SUPABASE_PROJECT_URL": "http://127.0.0.1:54321"};',
      'import { createClient } from "/node_modules/.vite/deps/@supabase_supabase-js.js";',
      'const url = import.meta.env.VITE_SUPABASE_PROJECT_URL;',
    ].join('\n');
    const env = parseServedEnv(served);
    expect(env.VITE_SUPABASE_URL).toBe('http://127.0.0.1:54321/functions/v1');
    expect(apiTargetsLocal(env)).toBe(true);
    expect(parseServedEnv('export default 1;')).toBeNull();
    expect(parseServedEnv('import.meta.env = {broken};')).toBeNull();
  });

  test('sameOrigin rejects other hosts and ports', () => {
    const base = 'http://127.0.0.1:5200';
    expect(sameOrigin('/org/kame-homes/dashboard', base)).toBe(true);
    expect(sameOrigin('http://127.0.0.1:5200/x', base)).toBe(true);
    expect(sameOrigin('//evil.example/x', base)).toBe(false);
    expect(sameOrigin('http://127.0.0.1:52001/', base)).toBe(false);
    expect(sameOrigin('https://kamespace.com/', base)).toBe(false);
  });

  test('onUi allows only the UI origin, not a blank page', () => {
    const ui = 'http://127.0.0.1:5200';
    expect(onUi('about:blank', ui)).toBe(false);
    expect(onUi('http://127.0.0.1:5200/org/x', ui)).toBe(true);
    expect(onUi('https://accounts.google.com/o/oauth2', ui)).toBe(false);
    expect(onUi('http://127.0.0.1:5201/', ui)).toBe(false);
  });

  test('insideDir does not match a sibling with the same prefix', () => {
    expect(insideDir('/w/721', '/w/721')).toBe(true);
    expect(insideDir('/w/721', '/w/721/ui')).toBe(true);
    expect(insideDir('/w/721', '/w/721-other')).toBe(false);
  });
});

describe('instance ownership', () => {
  const root = '/w/721';

  test('a reused UI with no listener is not ours', () => {
    expect(uiOwned({ reused: true }, null, root)).toBe(false);
  });

  test('a reused UI must listen from inside the worktree', () => {
    expect(uiOwned({ reused: true }, { pid: 9, pgid: 9, cwd: '/w/721/ui' }, root)).toBe(true);
    expect(uiOwned({ reused: true }, { pid: 9, pgid: 9, cwd: '/w/721-other/ui' }, root)).toBe(
      false
    );
  });

  test('a UI up started must listen from its own process group', () => {
    expect(uiOwned({ pid: 40 }, { pid: 41, pgid: 40, cwd: '/elsewhere' }, root)).toBe(true);
    expect(uiOwned({ pid: 40 }, { pid: 77, pgid: 77, cwd: '/w/721/ui' }, root)).toBe(false);
  });

  test('a claim is live only while the up that wrote it runs', () => {
    expect(claimLive(claimOf(process.pid))).toBe(true);
    expect(claimLive({ ...claimOf(process.pid), claimedStart: 'Mon Jan  1 00:00:00 2001' })).toBe(
      false
    );
    expect(claimLive({ claimedBy: 2 ** 22 + 1, claimedStart: 'x' })).toBe(false);
  });

  test('a second claim on the state file fails', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'verify-claim-')), 'state.json');
    claimFile(file, '{"claimedBy":1}\n');
    expect(() => claimFile(file, '{"claimedBy":2}\n')).toThrow(/another up is starting/);
    expect(readFileSync(file, 'utf8')).toBe('{"claimedBy":1}\n');
  });
});

describe('console', () => {
  test('errors still buffered in the page are reported with the saved log', () => {
    const saved = `${JSON.stringify({ at: 't0', kind: 'http', text: '500 GET /x' })}\n`;
    expect(consoleEntries(saved, [{ kind: 'console', text: 'boom' }], 't1')).toEqual([
      { at: 't0', kind: 'http', text: '500 GET /x' },
      { at: 't1', kind: 'console', text: 'boom', between: true },
    ]);
    expect(consoleEntries('', [], 't1')).toEqual([]);
  });
});

describe('screenshot paths', () => {
  const dir = '/evidence/kame-space-725/abc';

  test('--name stays a file inside the evidence folder', () => {
    expect(evidenceFile(dir, { name: 'bookings', width: 375 })).toBe(`${dir}/bookings-375.png`);
    expect(evidenceFile(dir, {})).toBe(`${dir}/verify.png`);
    expect(evidenceFile(dir, { name: 'home', prefix: 'ts-' })).toBe(`${dir}/ts-home.png`);
  });

  test('--name cannot leave the evidence folder', () => {
    for (const name of ['../escape', '/tmp/escape', 'a/b', '..', '.hidden', '']) {
      expect(() => evidenceFile(dir, { name })).toThrow(/not a plain file name/);
    }
  });

  test('--pr needs the kame-ops evidence folder', () => {
    const home = mkdtempSync(join(tmpdir(), 'verify-home-'));
    const root = join(home, 'evidence');
    expect(() => prEvidenceDir(root, 725, 'abcdef0123456789')).toThrow(
      /no kame-ops evidence folder/
    );
    mkdirSync(root);
    expect(prEvidenceDir(root, 725, 'abcdef0123456789')).toBe(
      join(root, 'kame-space-725', 'abcdef012345')
    );
  });
});

describe('seed data', () => {
  test('doctor signs in with the same password the app uses', () => {
    const source = readFileSync(
      new URL('../../../ui/src/features/guest/auth/lib/localTestAuth.ts', import.meta.url),
      'utf8'
    );
    expect(source.match(/LOCAL_TEST_PASSWORD = '([^']+)'/)?.[1]).toBe(SEED_PASSWORD);
  });
});

describe('viewports', () => {
  const widths = (text) => [...text.matchAll(/\*\*(\d+) px\*\*/g)].map((m) => Number(m[1]));

  test('match the widths the repo mobile rules require', () => {
    const rule = readFileSync(
      new URL('../../../.cursor/rules/mobile-responsive.mdc', import.meta.url),
      'utf8'
    );
    expect(VIEWPORTS).toEqual(widths(rule));
  });

  test('each width uses its device height, and phones and tablets get touch', () => {
    expect(VIEWPORTS.map((w) => [w, viewportHeight(w), isTouch(w)])).toEqual([
      [375, 667, true],
      [390, 844, true],
      [768, 1024, true],
      [1024, 768, false],
      [1440, 900, false],
    ]);
  });

  test('the evidence loop in SKILL.md covers every width', () => {
    const skill = readFileSync(new URL('./SKILL.md', import.meta.url), 'utf8');
    expect(skill).toContain(`for w in ${VIEWPORTS.join(' ')}; do`);
  });
});

describe('--nth', () => {
  test('stays within the matches', () => {
    expect(nthWithin(3, 2, 'button "Save"')).toBe(2);
    expect(nthWithin(1, undefined, 'button "Save"')).toBe(0);
    expect(() => nthWithin(2, 2, 'button "Save"')).toThrow(/past the 2 matches/);
  });
});

describe('redaction', () => {
  test('hides token-like query and fragment values, keeps the rest', () => {
    expect(
      redact(
        '500 GET http://127.0.0.1:5200/guest/complete?token=abc123&step=2#access_token=eyJx&type=magic'
      )
    ).toBe(
      '500 GET http://127.0.0.1:5200/guest/complete?token=[redacted]&step=2#access_token=[redacted]&type=magic'
    );
    for (const name of [
      'code',
      'apikey',
      'client_secret',
      'password',
      'sig',
      'X-Amz-Signature',
      'refresh_token',
      'auth',
    ]) {
      expect(redact(`http://x.test/a?${name}=s3cr3t&ok=1`)).toBe(
        `http://x.test/a?${name}=[redacted]&ok=1`
      );
    }
    expect(
      redact('pageerror: bad jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl here')
    ).toBe('pageerror: bad jwt [redacted-jwt] here');
    expect(redact('http://127.0.0.1:5200/bookings?q=Tomas&page=2')).toBe(
      'http://127.0.0.1:5200/bookings?q=Tomas&page=2'
    );
  });

  test('every reply the CLI prints is redacted', () => {
    const script = `import { emit } from ${JSON.stringify(CLI)};
      emit(JSON.stringify({ url: 'http://127.0.0.1:5200/x?token=s3cr3t' }), 0);`;
    const run = spawnSync('node', ['--input-type=module', '-e', script], { encoding: 'utf8' });
    expect(run.stdout).not.toContain('s3cr3t');
    expect(run.stdout).toContain('token=[redacted]');
  });
});

describe('up on a running instance', () => {
  const state = { ui: { port: 5200, reused: false }, theme: 'light' };

  test('refuses --fresh and a different --port instead of ignoring them', () => {
    expect(upConflict(state, { fresh: true })).toMatch(/--fresh/);
    expect(upConflict(state, { port: 5201 })).toMatch(/--port 5201/);
    expect(upConflict(state, { port: 5200 })).toBeNull();
    expect(upConflict(state, {})).toBeNull();
  });
});

describe('flag checks', () => {
  test('--port must be a real port', () => {
    expect(() => parseArgs(['up', '--port', '0'])).toThrow(/--port/);
    expect(() => parseArgs(['up', '--port', '70000'])).toThrow(/--port/);
    expect(parseArgs(['up', '--port', '5201']).flags.port).toBe(5201);
  });

  test('--width must be a real screen width', () => {
    expect(() => parseArgs(['open', '/', '--width', '0'])).toThrow(/--width/);
    expect(() => parseArgs(['open', '/', '--width', '9000'])).toThrow(/--width/);
    expect(parseArgs(['open', '/', '--width', '320']).flags.width).toBe(320);
  });

  test('screenshot takes a file path or --pr, not both', () => {
    expect(() => parseArgs(['screenshot', '/tmp/a.png', '--pr', '725'])).toThrow(/--pr/);
  });
});

describe('control.mjs CLI', () => {
  test('a large JSON reply reaches a pipe in full before the process exits', () => {
    const script = `import { emit } from ${JSON.stringify(CLI)};
      emit('x'.repeat(300000), 0);`;
    const child = spawnSync('sh', ['-c', 'node --input-type=module -e "$S" | wc -c'], {
      encoding: 'utf8',
      env: { ...process.env, S: script },
    });
    expect(child.status).toBe(0);
    expect(Number(child.stdout.trim())).toBe(300001);
  });

  test('--help exits 0 and lists every subcommand', () => {
    const run = spawnSync('node', [CLI, '--help'], { encoding: 'utf8' });
    expect(run.status).toBe(0);
    for (const name of Object.keys(COMMANDS)) expect(run.stdout).toContain(`  ${name}`);
  });

  test('a usage error exits 2 with JSON on stdout', () => {
    const run = spawnSync('node', [CLI, 'click'], { encoding: 'utf8' });
    expect(run.status).toBe(2);
    expect(JSON.parse(run.stdout)).toMatchObject({ ok: false });
  });
});
