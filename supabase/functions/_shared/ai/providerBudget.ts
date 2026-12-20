/**
 * Per-provider budget cap for the AI gateway (issue #754). `AI_BUDGET_USD_<PROVIDER>`
 * (ANTHROPIC, OPENAI, OPENCODE_GO) caps a provider's spend for its credit cycle, so prepaid
 * credits never roll into card charges: a provider at or over its cap is dropped from the chain
 * before the call. Unset, zero or invalid means no cap.
 *
 * The cycle starts on day `AI_BUDGET_CYCLE_DAY_<PROVIDER>` (1 to 28, UTC, default 1) because
 * Claude and OpenAI credits refill on the plan renewal date, not on the 1st.
 *
 * Spend is the sum of `ai_provider_usage_daily` since the cycle start, which the gateway
 * increments with the answering provider on every non-cached call (`recordProviderSpend`). It is
 * cached per isolate for CACHE_TTL_MS, so a cap can be overshot by about a minute of spend. A
 * failed read lets the call through (with a warning): a broken table must not turn AI off.
 */

import { logEvent } from '../requestLog.ts';
import { createClient } from '../supabaseJs.ts';
import { type AiProvider, type ProviderId, providerVendor } from './providers.ts';

const CACHE_TTL_MS = 60_000;

type SpendReader = (provider: AiProvider, sinceDate: string) => Promise<number>;

const cache = new Map<
  string,
  { at: number; cycleStart: string; spentUsd: Promise<number | null> }
>();

const envSuffix = (provider: AiProvider) => provider.toUpperCase();

/** The cap in USD for a provider, or null when none is set. */
export function providerBudgetCapUsd(provider: AiProvider): number | null {
  const n = Number(Deno.env.get(`AI_BUDGET_USD_${envSuffix(provider)}`)?.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** First day (UTC, YYYY-MM-DD) of the credit cycle that contains `now`. */
export function creditCycleStart(provider: AiProvider, now: Date): string {
  const raw = Number(Deno.env.get(`AI_BUDGET_CYCLE_DAY_${envSuffix(provider)}`)?.trim());
  const day = Number.isInteger(raw) && raw >= 1 && raw <= 28 ? raw : 1;
  let year = now.getUTCFullYear();
  let month = now.getUTCMonth();
  if (now.getUTCDate() < day) {
    month -= 1;
    if (month < 0) {
      month = 11;
      year -= 1;
    }
  }
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function db() {
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return null;
  return createClient(url, key);
}

const readSpendFromDb: SpendReader = async (provider, sinceDate) => {
  const sb = db();
  if (!sb) throw new Error('Supabase env not configured');
  const { data, error } = await sb
    .from('ai_provider_usage_daily')
    .select('cost_usd')
    .eq('provider', provider)
    .gte('usage_date', sinceDate);
  if (error) throw new Error(error.message);
  return (data ?? []).reduce((sum, row) => sum + Number(row.cost_usd ?? 0), 0);
};

let readSpend: SpendReader = readSpendFromDb;

export function setProviderSpendReaderForTests(reader: SpendReader | null): void {
  readSpend = reader ?? readSpendFromDb;
}

export function resetProviderBudgetForTests(): void {
  cache.clear();
  readSpend = readSpendFromDb;
}

function spendThisCycle(provider: AiProvider, cycleStart: string, now: number) {
  const hit = cache.get(provider);
  if (hit && hit.cycleStart === cycleStart && now - hit.at < CACHE_TTL_MS) {
    return hit.spentUsd;
  }
  const spentUsd = readSpend(provider, cycleStart).catch((err: Error) => {
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: 'none',
      event: 'ai.provider.budget_read_failed',
      meta: { provider, error: err.message },
    });
    return null;
  });
  cache.set(provider, { at: now, cycleStart, spentUsd });
  return spentUsd;
}

/** Drops the steps whose provider is at or over its budget cap, logging each skipped provider. */
export async function stepsWithinBudget<T extends { provider: ProviderId }>(
  steps: T[],
  now = Date.now()
): Promise<T[]> {
  const isOver = new Map<AiProvider, boolean>();
  for (const { provider: id } of steps) {
    const vendor = providerVendor(id);
    const capUsd = providerBudgetCapUsd(vendor);
    if (capUsd === null || isOver.has(vendor)) continue;
    const cycleStart = creditCycleStart(vendor, new Date(now));
    const spentUsd = await spendThisCycle(vendor, cycleStart, now);
    const over = spentUsd !== null && spentUsd >= capUsd;
    isOver.set(vendor, over);
    if (over) {
      logEvent('warn', {
        fn: 'ai-gateway',
        requestId: 'none',
        event: 'ai.provider.budget_skipped',
        meta: { provider: vendor, capUsd, spentUsd, cycleStart },
      });
    }
  }
  return steps.filter((s) => !isOver.get(providerVendor(s.provider)));
}

/**
 * Adds one answered call to the provider's daily rollup. Best-effort: a failure is logged and
 * never fails the caller's finished generation.
 */
export async function recordProviderSpend(provider: AiProvider, costUsd: number): Promise<void> {
  const sb = db();
  if (!sb) return;
  try {
    const { error } = await sb.rpc('increment_ai_provider_usage_daily', {
      p_provider: provider,
      p_usage_date: new Date().toISOString().slice(0, 10),
      p_call_count: 1,
      p_cost_usd: Math.max(0, costUsd),
    });
    if (error) throw new Error(error.message);
  } catch (err) {
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: 'none',
      event: 'ai.provider.spend_record_failed',
      meta: { provider, error: (err as Error).message },
    });
  }
}
