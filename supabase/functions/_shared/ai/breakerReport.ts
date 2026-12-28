/**
 * Breakers live in each edge isolate (chainRunner.ts), so the admin health page cannot read them.
 * Each trip is saved here for display only: chains never read it back.
 */

import type { ChainStep } from '../aiModelRouter.ts';
import { runAfterResponse } from '../backgroundTask.ts';
import { createServiceClient } from '../orgAuth.ts';
import type { AiErrorCode } from './llmTransport.ts';
import type { ProviderId } from './providers.ts';

export const BREAKER_ROW_PREFIX = 'ai_breaker.';

export type BreakerTripCode = Extract<
  AiErrorCode,
  'quota_exhausted' | 'rate_limited' | 'auth' | 'timeout' | 'network' | 'provider_error'
>;

export type BreakerTrip = {
  step: Pick<ChainStep, 'provider' | 'model'>;
  code: BreakerTripCode;
  downUntil: number;
};

export type BreakerTripMeta = {
  provider: ProviderId;
  model: string;
  code: BreakerTripCode;
  down_until: string;
};

/** One row per provider, model and reason. */
export function breakerTripRow({ step, code, downUntil }: BreakerTrip, now = Date.now()) {
  const { provider, model } = step;
  const meta: BreakerTripMeta = {
    provider,
    model,
    code,
    down_until: new Date(downUntil).toISOString(),
  };
  return {
    probe_id: `${BREAKER_ROW_PREFIX}${provider}:${model}:${code}`,
    status: code === 'auth' ? 'error' : 'warn',
    detail: code,
    meta,
    checked_at: new Date(now).toISOString(),
  };
}

/** Isolates trip on their own, so the saved row keeps the latest `down_until`, not the last write. */
export function reportBreakerTrip(trip: BreakerTrip): Promise<void> {
  return runAfterResponse('ai-breaker', async () => {
    const row = breakerTripRow(trip);
    const rows = () => createServiceClient().from('system_health_probe_results');
    const inserted = await rows().upsert(row, { ignoreDuplicates: true });
    if (inserted.error) throw new Error(inserted.error.message);
    const extended = await rows()
      .update(row)
      .eq('probe_id', row.probe_id)
      .lt('meta->>down_until', row.meta.down_until);
    if (extended.error) throw new Error(extended.error.message);
  });
}
