import { afterEach, expect, test } from 'bun:test';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dirs: string[] = [];
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })));

/** Runs the real builder in a throwaway root, with `supabase status` stubbed out. */
function build(envLocal?: string): Record<string, string> {
  const root = mkdtempSync(join(tmpdir(), 'fn-env-'));
  dirs.push(root);
  mkdirSync(join(root, 'scripts/dev'), { recursive: true });
  mkdirSync(join(root, 'supabase'));
  copyFileSync(
    join(import.meta.dir, 'build-local-functions-env.sh'),
    join(root, 'scripts/dev/build-local-functions-env.sh')
  );
  writeFileSync(
    join(root, 'scripts/dev/export-local-supabase-runtime-env.sh'),
    'export SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_SERVICE_ROLE_KEY=stub\n'
  );
  if (envLocal !== undefined) writeFileSync(join(root, 'supabase/.env.local'), envLocal);
  const run = Bun.spawnSync(['bash', join(root, 'scripts/dev/build-local-functions-env.sh')], {
    env: { PATH: process.env.PATH ?? '' },
  });
  expect(run.exitCode).toBe(0);
  const out = readFileSync(join(root, 'supabase/.temp/functions-serve.env'), 'utf8');
  return Object.fromEntries(
    out
      .split('\n')
      .filter((line) => line.includes('='))
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)])
  );
}

test('a setup without the two local secrets still gets them', () => {
  for (const env of [build(), build('ENVIRONMENT=development\nIDENTITY_HASH_PEPPER=\n')]) {
    expect(env.IDENTITY_HASH_PEPPER).toStartWith('local-dev-only-');
    expect(env.GUEST_BOOKING_ACCESS_SECRET).toStartWith('local-dev-only-');
  }
});

test('a value in supabase/.env.local wins', () => {
  const env = build('IDENTITY_HASH_PEPPER=mine\nGUEST_BOOKING_ACCESS_SECRET=also-mine');
  expect(env.IDENTITY_HASH_PEPPER).toBe('mine');
  expect(env.GUEST_BOOKING_ACCESS_SECRET).toBe('also-mine');
});
