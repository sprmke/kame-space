import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import {
  COMMANDS,
  UsageError,
  apiTargetsLocal,
  insideDir,
  isLocalUrl,
  parseArgs,
  sameOrigin,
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

  test('sameOrigin rejects other hosts and ports', () => {
    const base = 'http://127.0.0.1:5200';
    expect(sameOrigin('/org/kame-homes/dashboard', base)).toBe(true);
    expect(sameOrigin('http://127.0.0.1:5200/x', base)).toBe(true);
    expect(sameOrigin('//evil.example/x', base)).toBe(false);
    expect(sameOrigin('http://127.0.0.1:52001/', base)).toBe(false);
    expect(sameOrigin('https://kamespace.com/', base)).toBe(false);
  });

  test('insideDir does not match a sibling with the same prefix', () => {
    expect(insideDir('/w/721', '/w/721')).toBe(true);
    expect(insideDir('/w/721', '/w/721/ui')).toBe(true);
    expect(insideDir('/w/721', '/w/721-other')).toBe(false);
  });
});

describe('control.mjs CLI', () => {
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
