import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { referenceSizeProblem } from '@/features/dashboard/marketing/lib/aiStudioReferenceSize';

const MB = 1024 * 1024;
const photos = (...sizes: number[]) => sizes.map((byte_size) => ({ byte_size }));

describe('referenceSizeProblem', () => {
  it('says nothing up to 30 MB together', () => {
    expect(referenceSizeProblem([])).toBeNull();
    expect(referenceSizeProblem(photos(10 * MB, 10 * MB, 10 * MB))).toBeNull();
  });

  it('names the total and the limit above it', () => {
    expect(referenceSizeProblem(photos(10 * MB, 10 * MB, 10 * MB, 8 * MB))).toBe(
      '38 MB of 30 MB. Remove a photo to continue.'
    );
    expect(referenceSizeProblem(photos(30 * MB, 1))).toContain('31 MB of 30 MB');
  });

  it('uses the same limit as the server', () => {
    const server = readFileSync(
      join(__dirname, '../../../../../../supabase/functions/_shared/marketingImageGenerationAi.ts'),
      'utf8'
    );
    expect(server).toContain('MAX_REFERENCE_TOTAL_BYTES = 30 * 1024 * 1024;');
  });
});
