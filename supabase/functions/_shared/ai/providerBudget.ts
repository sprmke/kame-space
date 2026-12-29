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
 * increments on every non-cached call to a cappable provider (`recordProviderSpend`), including a
 * failed step that reported usage on an empty answer. It is cached per isolate for CACHE_TTL_MS,
 * so a cap can be overshot by about a minute of spend. A failed or slow (over 2 s) read lets the
 * call through (with a warning) and is retried after FAILED_READ_TTL_MS: a broken table must not
 * turn AI off. OpenCode Go is a flat plan priced at 0, so its recorded spend stays 0 and its cap
 * never trips unless a price is configured.
 */

import { logEvent } from '../requestLog.ts';
import { createClient } from '../supabaseJs.ts';
import { type AiProvider, type ProviderId, providerVendor } from './providers.ts';

const CACHE_TTL_MS = 60_000;
const FAILED_READ_TTL_MS = 5_000;
const DEFAULT_DB_TIMEOUT_MS = 2_000;
let dbTimeoutMs = DEFAULT_DB_TIMEOUT_MS;

/** Rejects when `work` takes longer than the database timeout, so a hung table never stalls a call. */
export function withDbTimeout<T>(work: PromiseLike<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), dbTimeoutMs);
    work.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

type SpendReader = (provider: AiProvider, sinceDate: string) => Promise<number>;

const cache = new Map<
  string,
  { at: number; cycleStart: string; spentUsd: Promise<number | null> }
>();

/** Providers with a cap; free-tier Gemini and Groq calls skip the rollup write. */
const CAPPABLE = new Set<AiProvider>(['anthropic', 'openai', 'opencode_go']);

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
    .gte('usage_date', sinceDate)
    .limit(40);
  if (error) throw new Error(error.message);
  // Summed in whole micro-dollars (cost_usd is NUMERIC(14, 6)) so 0.7 + 0.1 reaches a 0.8 cap.
  const micros = (data ?? []).reduce(
    (sum, row) => sum + Math.round(Number(row.cost_usd) * 1_000_000),
    0
  );
  return micros / 1_000_000;
};

let readSpend: SpendReader = readSpendFromDb;

export function setProviderSpendReaderForTests(reader: SpendReader | null): void {
  readSpend = reader ?? readSpendFromDb;
}

export function resetProviderBudgetForTests(): void {
  cache.clear();
  readSpend = readSpendFromDb;
  dbTimeoutMs = DEFAULT_DB_TIMEOUT_MS;
}

export function setProviderBudgetTimeoutForTests(ms: number): void {
  dbTimeoutMs = ms;
}

function spendThisCycle(provider: AiProvider, cycleStart: string, now: number) {
  const hit = cache.get(provider);
  if (hit && hit.cycleStart === cycleStart && now - hit.at < CACHE_TTL_MS) {
    return hit.spentUsd;
  }
  const spentUsd = withDbTimeout(readSpend(provider, cycleStart)).catch((err: Error) => {
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: 'none',
      event: 'ai.provider.budget_read_failed',
      meta: { provider, error: err.message },
    });
    // Back-date the entry so a short database error does not lift the cap for a whole minute.
    const at = now - CACHE_TTL_MS + FAILED_READ_TTL_MS;
    cache.set(provider, { at, cycleStart, spentUsd: Promise.resolve(null) });
    return null;
  });
  cache.set(provider, { at: now, cycleStart, spentUsd });
  return spentUsd;
}

export type ProviderSpend = { cycleStart: string; spentUsd: number; capUsd: number | null };

/**
 * Spend this credit cycle and the cap, for the admin health page. Null when it could not be read,
 * or when there is nothing to show (no cap and no spend, e.g. the flat OpenCode Go plan).
 */
export async function providerCycleSpend(
  provider: AiProvider,
  now = Date.now()
): Promise<ProviderSpend | null> {
  const cycleStart = creditCycleStart(provider, new Date(now));
  const capUsd = providerBudgetCapUsd(provider);
  const spentUsd = await spendThisCycle(provider, cycleStart, now);
  if (spentUsd === null || (spentUsd === 0 && capUsd === null)) return null;
  return { cycleStart, spentUsd, capUsd };
}

/** Drops the steps whose provider is at or over its budget cap, logging each skipped provider. */
export async function stepsWithinBudget<T extends { provider: ProviderId }>(
  steps: T[],
  now = Date.now()
): Promise<T[]> {
  const capped = new Map<AiProvider, number>();
  for (const { provider: id } of steps) {
    const vendor = providerVendor(id);
    const capUsd = providerBudgetCapUsd(vendor);
    if (capUsd !== null) capped.set(vendor, capUsd);
  }
  const over = new Set<AiProvider>();
  await Promise.all(
    [...capped].map(async ([vendor, capUsd]) => {
      const cycleStart = creditCycleStart(vendor, new Date(now));
      const spentUsd = await spendThisCycle(vendor, cycleStart, now);
      if (spentUsd === null || spentUsd < capUsd) return;
      over.add(vendor);
      logEvent('warn', {
        fn: 'ai-gateway',
        requestId: 'none',
        event: 'ai.provider.budget_skipped',
        meta: { provider: vendor, capUsd, spentUsd, cycleStart },
      });
    })
  );
  return steps.filter((s) => !over.has(providerVendor(s.provider)));
}

/**
 * Adds one call to the provider's daily rollup. Rejects when the write fails, so run it
 * through `runAfterResponse`: that logs and captures the failure and keeps the finished generation.
 */
export async function recordProviderSpend(provider: AiProvider, costUsd: number): Promise<void> {
  if (!CAPPABLE.has(provider)) return;
  const sb = db();
  if (!sb) return;
  const { error } = await withDbTimeout(
    sb.rpc('increment_ai_provider_usage_daily', {
      p_provider: provider,
      p_usage_date: new Date().toISOString().slice(0, 10),
      p_call_count: 1,
      p_cost_usd: Number.isFinite(costUsd) ? Math.max(0, costUsd) : 0,
    })
  );
  if (error) throw new Error(error.message);
}
