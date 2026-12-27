import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { LEGAL_LAST_UPDATED } from '@/lib/legal/legalMeta';

describe('terms version parity', () => {
  it('keeps the server Terms version equal to the policies date', () => {
    const server = readFileSync(
      resolve(__dirname, '../../../../supabase/functions/_shared/onboardingTerms.ts'),
      'utf8'
    );
    const match = server.match(/export const TERMS_VERSION = '([^']+)'/);
    expect(match?.[1]).toBe(LEGAL_LAST_UPDATED);
  });
});
