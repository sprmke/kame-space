import type { MarketingGenerationReference } from '@/features/dashboard/marketing/lib/marketingGenerationTypes';

/** Mirror: supabase/functions/_shared/marketingImageGenerationAi.ts#MAX_REFERENCE_TOTAL_BYTES. */
const MAX_REFERENCE_TOTAL_MB = 30;
const MB = 1024 * 1024;

/**
 * What to tell the host when the photos of one generation are too large together, or null when
 * they fit. Rounded up, so a total just over the limit never reads as "30 MB of 30 MB".
 */
export function referenceSizeProblem(
  references: Array<Pick<MarketingGenerationReference, 'byte_size'>>
): string | null {
  const total = references.reduce((sum, reference) => sum + reference.byte_size, 0);
  if (total <= MAX_REFERENCE_TOTAL_MB * MB) return null;
  return `${Math.ceil(total / MB)} MB of ${MAX_REFERENCE_TOTAL_MB} MB. Remove a photo to continue.`;
}
