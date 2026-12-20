import { describe, expect, it } from 'vitest';

import {
  PROVIDER_IDS,
  providerVendor,
} from '../../../../../../supabase/functions/_shared/ai/providers.ts';
import { IMPORT_AI_PROVIDERS } from './importBatch';

describe('import column-mapping provider contract', () => {
  it('accepts every vendor the AI gateway can answer with, plus none', () => {
    const vendors = new Set(PROVIDER_IDS.map(providerVendor));
    expect([...IMPORT_AI_PROVIDERS].sort()).toEqual([...vendors, 'none'].sort());
  });
});
