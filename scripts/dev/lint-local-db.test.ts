import { describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const SCRIPT = join(import.meta.dir, 'lint-local-db.sh');

function lint(results: unknown[]) {
  const file = join(mkdtempSync(join(tmpdir(), 'db-lint-')), 'lint.json');
  writeFileSync(file, JSON.stringify({ results }));
  const run = Bun.spawnSync(['bash', SCRIPT], { env: { ...process.env, DB_LINT_JSON: file } });
  return { code: run.exitCode, out: run.stdout.toString(), err: run.stderr.toString() };
}

const error = (fn: string, message: string) => ({
  function: fn,
  issues: [{ level: 'error', message }],
});

const MANAGED = error(
  'extensions.apply_pg_net_grants',
  'function extensions.grant_pg_net_api_access(name, regprocedure[]) does not exist'
);

describe('lint-local-db.sh', () => {
  test('ignores errors in Supabase-managed extensions functions', () => {
    const { code, out } = lint([MANAGED]);
    expect(code).toBe(0);
    expect(out).toContain('1 Supabase-managed extensions function error(s) ignored');
  });

  test('still fails on an error in our own schema next to a managed one', () => {
    const { code, err } = lint([MANAGED, error('public.my_fn', 'column "x" does not exist')]);
    expect(code).toBe(1);
    expect(err).toContain('db lint: 1 error(s)');
    expect(err).toContain('public.my_fn');
    expect(err).not.toContain('extensions.apply_pg_net_grants');
  });

  test('still ignores the pg_cron reference', () => {
    const { code } = lint([error('public.schedule_job', 'relation "cron.job" does not exist')]);
    expect(code).toBe(0);
  });
});
