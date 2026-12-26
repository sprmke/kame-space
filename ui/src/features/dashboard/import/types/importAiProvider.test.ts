import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { IMPORT_AI_PROVIDERS } from './importBatch';

const PROVIDERS_FILE = resolve(
  import.meta.dirname,
  '../../../../../../supabase/functions/_shared/ai/providers.ts'
);

describe('import column-mapping provider contract', () => {
  it('accepts every vendor the AI gateway can answer with, plus none', () => {
    const source = readFileSync(PROVIDERS_FILE, 'utf8');
    const vendors = new Set([...source.matchAll(/^\s+vendor: '(\w+)',$/gm)].map((m) => m[1]));
    expect(vendors.size).toBeGreaterThan(0);
    expect([...IMPORT_AI_PROVIDERS].sort()).toEqual([...vendors, 'none'].sort());
  });
});
