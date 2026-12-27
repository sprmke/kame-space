import { describe, expect, test } from 'bun:test';

import { decide } from './vercel-ignore-build.mjs';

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
});
