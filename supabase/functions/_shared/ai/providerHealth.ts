/**
 * AI provider health probe (settings pages, receipt-validation status, health checks).
 * One tiny unbilled call through the gateway, memoized per isolate so page loads never
 * trigger a model call each time. Errors are host-facing text, never provider dumps.
 */

import { isAiVerifyChainConfigured } from '../aiModelRouter.ts';
import { toHostFacingError } from '../hostFacingError.ts';
import type { SupabaseClient } from '../supabaseJs.ts';
import type { ProbeResultRow } from '../systemHealth/probes.ts';
import { BREAKER_ROW_PREFIX, type BreakerTripCode, type BreakerTripMeta } from './breakerReport.ts';
import { generateText } from './llmClient.ts';
import { isGeminiConfigured, isGroqConfigured } from './llmTransport.ts';
import { definePrompt } from './prompt.ts';
import { providerCycleSpend, type ProviderSpend } from './providerBudget.ts';
import {
  type AiProvider,
  configuredAiProviders,
  isProviderConfigured,
  PROVIDER_IDS,
  type ProviderId,
  providerVendor,
} from './providers.ts';

export type AiProviderHealth = {
  available: boolean;
  geminiConfigured: boolean;
  groqConfigured: boolean;
  configuredProviders: AiProvider[];
  latencyMs: number | null;
  error: string | null;
};

const PROBE_PROMPT = definePrompt({ id: 'provider_probe', version: '2026-09-24.1' });
const MEMO_TTL_MS = 5 * 60_000;

let memo: { at: number; value: AiProviderHealth } | null = null;

export async function probeAiProviders(
  options: { force?: boolean } = {}
): Promise<AiProviderHealth> {
  if (!options.force && memo && Date.now() - memo.at < MEMO_TTL_MS) return memo.value;

  const geminiConfigured = isGeminiConfigured();
  const groqConfigured = isGroqConfigured();
  const configuredProviders = configuredAiProviders();
  let value: AiProviderHealth;

  if (!isAiVerifyChainConfigured() && !geminiConfigured && !groqConfigured) {
    value = {
      available: false,
      geminiConfigured,
      groqConfigured,
      configuredProviders,
      latencyMs: null,
      error: 'AI is not configured',
    };
  } else {
    try {
      const result = await generateText({
        feature: 'ai_integration_verify',
        prompt: PROBE_PROMPT,
        system: '',
        user: 'Reply with exactly: ok',
        temperature: 0,
        maxOutputTokens: 8,
        billing: { organizationId: null, mode: 'none' },
      });
      value = {
        available: true,
        geminiConfigured,
        groqConfigured,
        configuredProviders,
        latencyMs: result.latencyMs,
        error: null,
      };
    } catch (err) {
      value = {
        available: false,
        geminiConfigured,
        groqConfigured,
        configuredProviders,
        latencyMs: null,
        error: toHostFacingError(err, 'AI is unavailable right now'),
      };
    }
  }

  memo = { at: Date.now(), value };
  return value;
}

export type ProviderTrip = { at: string; code: BreakerTripCode; downUntil: string };

/** `lastTrip`: the longest trip any edge isolate reported in the last 24h, still open or not. */
export type AiProviderStatus = { provider: ProviderId; vendor: AiProvider } & (
  { breaker: 'open'; lastTrip: ProviderTrip } | { breaker: 'closed'; lastTrip: ProviderTrip | null }
);

type HealthRow = Pick<ProbeResultRow, 'probe_id' | 'meta' | 'checked_at'>;

const DAY_MS = 24 * 60 * 60_000;

/** Every configured provider with its breaker state, from the trips saved by breakerReport.ts. */
export function aiProviderStatuses(rows: HealthRow[], now = Date.now()): AiProviderStatus[] {
  const trips = rows
    .filter(
      (row) =>
        row.probe_id.startsWith(BREAKER_ROW_PREFIX) && now - Date.parse(row.checked_at) < DAY_MS
    )
    .map((row) => ({ at: row.checked_at, ...(row.meta as BreakerTripMeta) }))
    .sort((a, b) => Date.parse(b.down_until) - Date.parse(a.down_until));

  return PROVIDER_IDS.filter(isProviderConfigured).map((provider): AiProviderStatus => {
    const base = { provider, vendor: providerVendor(provider) };
    const trip = trips.find((t) => t.provider === provider);
    if (!trip) return { ...base, breaker: 'closed', lastTrip: null };
    const lastTrip = { at: trip.at, code: trip.code, downUntil: trip.down_until };
    return { ...base, breaker: Date.parse(trip.down_until) > now ? 'open' : 'closed', lastTrip };
  });
}

export type AiProviderTraffic = {
  calls: number;
  errors: number;
  rate_limited?: number;
  auth?: number;
  spend?: ProviderSpend | null;
};

/**
 * 24h calls and credit-cycle spend for the providers `get_system_health_snapshot()` does not count
 * (it reads Gemini and Groq only). Rate limits and rejected keys show through the breaker state
 * instead. A provider whose calls cannot be read is left out, so the health page still loads.
 */
export async function loadCreditProviderTraffic(
  supabase: SupabaseClient,
  now = Date.now()
): Promise<Record<string, AiProviderTraffic>> {
  const since = new Date(now - DAY_MS).toISOString();
  const vendors = configuredAiProviders().filter((v) => v !== 'gemini' && v !== 'groq');
  const entries = await Promise.all(
    vendors.map(async (vendor) => {
      const events = () =>
        supabase
          .from('ai_platform_usage_events')
          .select('id', { count: 'exact', head: true })
          .eq('provider', vendor)
          .gt('created_at', since);
      const [calls, errors, spend] = await Promise.all([
        events(),
        events().eq('status', 'error'),
        providerCycleSpend(vendor, now),
      ]);
      const error = calls.error ?? errors.error;
      if (error) {
        console.warn(`[providerHealth] ${vendor} calls could not be read:`, error.message);
        return [];
      }
      const traffic: AiProviderTraffic = {
        calls: calls.count ?? 0,
        errors: errors.count ?? 0,
        spend,
      };
      return [[vendor, traffic] as const];
    })
  );
  return Object.fromEntries(entries.flat());
}
