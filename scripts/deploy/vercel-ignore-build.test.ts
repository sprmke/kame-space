import { describe, expect, test } from 'bun:test';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { changedFiles, decide } from './vercel-ignore-build.mjs';

const preview = { VERCEL_ENV: 'preview', VERCEL_GIT_PREVIOUS_SHA: 'abc123' };

describe('vercel ignore build step', () => {
  test('skips a docs-only change', () => {
    expect(decide(preview, ['docs/workflow/plan.md', 'README.md'])).toBe('skip');
  });

  test('skips an edge function or migration change outside _shared', () => {
    expect(
      decide(preview, [
        'supabase/functions/get-booking/index.ts',
        'supabase/migrations/20261227000000_x.sql',
        '.github/workflows/ci.yml',
      ])
    ).toBe('skip');
  });

  test('builds when the app changes', () => {
    expect(decide(preview, ['docs/a.md', 'ui/src/App.tsx'])).toBe('build');
  });

  test('builds when code the app imports changes', () => {
    expect(decide(preview, ['supabase/functions/_shared/uploadLimits.ts'])).toBe('build');
    expect(decide(preview, ['marketing/social/src/mascot/kamePose.ts'])).toBe('build');
    expect(decide(preview, ['scripts/pwa/generate-precache-tiers.mjs'])).toBe('build');
    expect(decide(preview, ['bun.lock'])).toBe('build');
  });

  test('builds a markdown file inside the app', () => {
    expect(decide(preview, ['ui/src/content/guide.md'])).toBe('build');
  });

  test('always builds production', () => {
    expect(decide({ ...preview, VERCEL_ENV: 'production' }, ['docs/a.md'])).toBe('build');
  });

  test('builds when there is no previous deploy or no file list', () => {
    expect(decide({ VERCEL_ENV: 'preview' }, ['docs/a.md'])).toBe('build');
    expect(decide(preview, null)).toBe('build');
    expect(decide(preview, [])).toBe('build');
  });

  test('a file moved from the app into docs/ still builds', () => {
    const repo = mkdtempSync(join(tmpdir(), 'ignore-build-'));
    const git = (...args: string[]) =>
      execFileSync(
        'git',
        [
          '-C',
          repo,
          '-c',
          'user.name=t',
          '-c',
          'user.email=t@t',
          '-c',
          'commit.gpgsign=false',
          ...args,
        ],
        {
          encoding: 'utf8',
        }
      ).trim();
    git('init', '-q');
    mkdirSync(join(repo, 'ui'));
    writeFileSync(join(repo, 'ui', 'guide.ts'), 'export const guide = "a long enough body";\n');
    git('add', '.');
    git('commit', '-q', '-m', 'one');
    const previous = git('rev-parse', 'HEAD');
    mkdirSync(join(repo, 'docs'));
    git('mv', 'ui/guide.ts', 'docs/guide.ts');
    git('commit', '-q', '-m', 'two');
    const files = changedFiles(previous, repo);
    expect(files).toContain('ui/guide.ts');
    expect(decide(preview, files)).toBe('build');
  });
});
