import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { resetBreakersForTests } from './chainRunner.ts';
import type { SupabaseClient } from '../supabaseJs.ts';
import { breakerTripRow } from './breakerReport.ts';
import { resetProviderBudgetForTests, setProviderSpendReaderForTests } from './providerBudget.ts';
import {
  aiProviderStatuses,
  loadCreditProviderTraffic,
  probeAiProviders,
} from './providerHealth.ts';

const realFetch = globalThis.fetch;
const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'OPENCODE_GO_API_KEY',
  'AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY',
] as const;

async function withEnv(env: Record<string, string>, fn: () => Promise<void>) {
  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, Deno.env.get(k)]));
  for (const k of ENV_KEYS) Deno.env.delete(k);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  resetBreakersForTests();
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    for (const k of ENV_KEYS) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test(
  'probeAiProviders - available when only a new provider serves the probe chain',
  async () => {
    await withEnv(
      { ANTHROPIC_API_KEY: 'sk-ant-test', AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY: 'anthropic' },
      async () => {
        globalThis.fetch = (() =>
          Promise.resolve(
            Response.json({
              type: 'message',
              content: [{ type: 'text', text: 'ok' }],
              usage: { input_tokens: 5, output_tokens: 1 },
            })
          )) as typeof fetch;
        const health = await probeAiProviders({ force: true });
        assertEquals(
          [health.available, health.geminiConfigured, health.error, health.configuredProviders],
          [true, false, null, ['anthropic']]
        );
      }
    );
  }
);

Deno.test('probeAiProviders - not configured when no provider has a key', async () => {
  await withEnv({}, async () => {
    const health = await probeAiProviders({ force: true });
    assertEquals([health.available, health.error], [false, 'AI is not configured']);
  });
});

Deno.test('probeAiProviders - names every configured provider, in registry order', async () => {
  await withEnv(
    { GROQ_API_KEY: 'gsk-test', OPENAI_API_KEY: 'sk-test', GEMINI_API_KEY: 'g-test' },
    async () => {
      globalThis.fetch = (() => Promise.reject(new Error('offline'))) as typeof fetch;
      const health = await probeAiProviders({ force: true });
      assertEquals(health.configuredProviders, ['openai', 'gemini', 'groq']);
    }
  );
});

Deno.test('aiProviderStatuses - every configured provider, with its breaker state', async () => {
  await withEnv(
    { ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o', OPENCODE_GO_API_KEY: 'c', GEMINI_API_KEYS: 'g' },
    () => {
      const now = Date.parse('2026-12-27T01:30:00.000Z');
      const trip = (
        provider: 'anthropic' | 'openai',
        model: string,
        code: 'quota_exhausted' | 'timeout',
        minutesAgo: number,
        downMinutes: number
      ) => {
        const at = now - minutesAgo * 60_000;
        const downUntil = at + downMinutes * 60_000;
        return breakerTripRow({ step: { provider, model }, code, downUntil }, at);
      };
      const statuses = aiProviderStatuses(
        [
          trip('anthropic', 'sonnet', 'quota_exhausted', 30, 60),
          trip('anthropic', 'sonnet', 'timeout', 5, 1),
          trip('openai', 'mini', 'timeout', 10, 1),
          { probe_id: 'gemini', meta: {}, checked_at: new Date(now).toISOString() },
        ],
        now
      );
      assertEquals(
        statuses.map((s) => [s.provider, s.breaker, s.lastTrip?.code ?? null]),
        [
          ['anthropic', 'open', 'quota_exhausted'],
          ['openai', 'closed', 'timeout'],
          ['opencode_go', 'closed', null],
          ['gemini_free', 'closed', null],
        ]
      );
      const dayLater = aiProviderStatuses([trip('openai', 'mini', 'timeout', 25 * 60, 1)], now);
      assertEquals(dayLater.find((s) => s.provider === 'openai')?.lastTrip, null);
      return Promise.resolve();
    }
  );
});

/** Head-count queries: `fail` makes one vendor's reads error. */
function countingClient(counts: Record<string, [number, number]>, fail?: string) {
  return {
    from: () => ({
      select: () => {
        let vendor = '';
        let errorsOnly = false;
        const query = {
          eq: (column: string, value: string) => {
            if (column === 'provider') vendor = value;
            else errorsOnly = true;
            return query;
          },
          gt: () => query,
          then: (resolve: (r: unknown) => void) =>
            resolve(
              vendor === fail
                ? { count: null, error: { message: 'down' } }
                : { count: counts[vendor][errorsOnly ? 1 : 0], error: null }
            ),
        };
        return query;
      },
    }),
  } as unknown as SupabaseClient;
}

Deno.test('loadCreditProviderTraffic - counts configured credit providers only', async () => {
  await withEnv({ ANTHROPIC_API_KEY: 'a', OPENAI_API_KEY: 'o', GEMINI_API_KEY: 'g' }, async () => {
    const traffic = await loadCreditProviderTraffic(
      countingClient({ anthropic: [12, 1], openai: [3, 0] })
    );
    assertEquals(
      Object.entries(traffic).map(([vendor, t]) => [vendor, t.calls, t.errors]),
      [
        ['anthropic', 12, 1],
        ['openai', 3, 0],
      ]
    );
    const partial = await loadCreditProviderTraffic(
      countingClient({ openai: [3, 0] }, 'anthropic')
    );
    assertEquals(Object.keys(partial), ['openai']);
  });
});

Deno.test('loadCreditProviderTraffic - carries the spend this credit cycle', async () => {
  await withEnv({ ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g' }, async () => {
    resetProviderBudgetForTests();
    setProviderSpendReaderForTests(() => Promise.resolve(12.4));
    try {
      const traffic = await loadCreditProviderTraffic(countingClient({ anthropic: [12, 1] }));
      assertEquals(traffic.anthropic.spend?.spentUsd, 12.4);
    } finally {
      resetProviderBudgetForTests();
    }
  });
});
