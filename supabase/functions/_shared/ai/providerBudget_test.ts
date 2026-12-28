/** Budget cap: under, at and over the cap, the credit cycle, the 60 s cache and a failed read. */
import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import type { ChainStep } from '../aiModelRouter.ts';
import { resetBreakersForTests, runChain } from './chainRunner.ts';
import { generateText } from './llmClient.ts';
import { AiProviderError } from './llmTransport.ts';
import {
  creditCycleStart,
  providerBudgetCapUsd,
  providerCycleSpend,
  recordProviderSpend,
  resetProviderBudgetForTests,
  setProviderBudgetTimeoutForTests,
  setProviderSpendReaderForTests,
  stepsWithinBudget,
} from './providerBudget.ts';

const step = (provider: ChainStep['provider']): ChainStep => ({
  provider,
  model: `${provider}-model`,
  inputUsdPer1M: 1,
  outputUsdPer1M: 2,
  timeoutMs: 1_000,
});
const CLAUDE = step('anthropic');
const OPENAI = step('openai');
const GROQ = step('groq');

const ENV = ['AI_BUDGET_USD_ANTHROPIC', 'AI_BUDGET_USD_OPENAI', 'AI_BUDGET_CYCLE_DAY_ANTHROPIC'];

async function withBudget(
  env: Record<string, string>,
  spend: Record<string, number | Error>,
  fn: (reads: string[]) => Promise<void>
) {
  const saved = Object.fromEntries(ENV.map((k) => [k, Deno.env.get(k)]));
  for (const k of ENV) Deno.env.delete(k);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  resetProviderBudgetForTests();
  resetBreakersForTests();
  const reads: string[] = [];
  setProviderSpendReaderForTests((provider, since) => {
    reads.push(`${provider}@${since}`);
    const value = spend[provider] ?? 0;
    return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
  });
  try {
    await fn(reads);
  } finally {
    resetProviderBudgetForTests();
    for (const k of ENV) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

const providersOf = (steps: ChainStep[]) => steps.map((s) => s.provider);

Deno.test('stepsWithinBudget - under the cap keeps the provider', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, { anthropic: 9.99 }, async () => {
    assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ])), ['anthropic', 'groq']);
  });
});

Deno.test('stepsWithinBudget - at the cap skips the provider', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, { anthropic: 10 }, async () => {
    assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ])), ['groq']);
  });
});

Deno.test('stepsWithinBudget - over the cap skips only the capped provider', async () => {
  await withBudget(
    { AI_BUDGET_USD_ANTHROPIC: '10', AI_BUDGET_USD_OPENAI: '5' },
    { anthropic: 25, openai: 1 },
    async () => {
      assertEquals(providersOf(await stepsWithinBudget([CLAUDE, OPENAI, GROQ])), [
        'openai',
        'groq',
      ]);
    }
  );
});

Deno.test('stepsWithinBudget - no cap set means no read and no skip', async () => {
  await withBudget({}, { anthropic: 1_000 }, async (reads) => {
    assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ])), ['anthropic', 'groq']);
    assertEquals(reads, []);
  });
});

Deno.test('stepsWithinBudget - a failed spend read fails open', async () => {
  await withBudget(
    { AI_BUDGET_USD_ANTHROPIC: '10' },
    {
      anthropic: new Error('db down'),
    },
    async () => {
      assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ])), ['anthropic', 'groq']);
    }
  );
});

Deno.test('stepsWithinBudget - a spend read that hangs fails open', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, {}, async () => {
    setProviderBudgetTimeoutForTests(20);
    setProviderSpendReaderForTests(() => new Promise<number>(() => {}));
    assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ])), ['anthropic', 'groq']);
  });
});

Deno.test('stepsWithinBudget - spend is cached for 60 seconds, then read again', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, { anthropic: 1 }, async (reads) => {
    const t0 = Date.parse('2026-12-21T01:00:00Z');
    await stepsWithinBudget([CLAUDE], t0);
    await stepsWithinBudget([CLAUDE], t0 + 59_000);
    assertEquals(reads.length, 1);
    await stepsWithinBudget([CLAUDE], t0 + 61_000);
    assertEquals(reads.length, 2);
  });
});

Deno.test('stepsWithinBudget - a failed spend read is retried after 5 seconds', async () => {
  const spend: Record<string, number | Error> = { anthropic: new Error('db down') };
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, spend, async (reads) => {
    const t0 = Date.parse('2026-12-21T01:00:00Z');
    await stepsWithinBudget([CLAUDE], t0);
    spend.anthropic = 10;
    await stepsWithinBudget([CLAUDE], t0 + 4_000);
    assertEquals(reads.length, 1);
    assertEquals(providersOf(await stepsWithinBudget([CLAUDE, GROQ], t0 + 6_000)), ['groq']);
  });
});

Deno.test('creditCycleStart - the cycle runs from the renewal day', () => {
  const saved = Deno.env.get('AI_BUDGET_CYCLE_DAY_ANTHROPIC');
  try {
    Deno.env.delete('AI_BUDGET_CYCLE_DAY_ANTHROPIC');
    assertEquals(creditCycleStart('anthropic', new Date('2026-12-21T05:00:00Z')), '2026-12-01');
    Deno.env.set('AI_BUDGET_CYCLE_DAY_ANTHROPIC', '15');
    assertEquals(creditCycleStart('anthropic', new Date('2026-12-21T05:00:00Z')), '2026-12-15');
    assertEquals(creditCycleStart('anthropic', new Date('2026-12-10T05:00:00Z')), '2026-11-15');
    assertEquals(creditCycleStart('anthropic', new Date('2027-01-03T05:00:00Z')), '2026-12-15');
    Deno.env.set('AI_BUDGET_CYCLE_DAY_ANTHROPIC', '31');
    assertEquals(creditCycleStart('anthropic', new Date('2026-12-21T05:00:00Z')), '2026-12-01');
  } finally {
    if (saved === undefined) Deno.env.delete('AI_BUDGET_CYCLE_DAY_ANTHROPIC');
    else Deno.env.set('AI_BUDGET_CYCLE_DAY_ANTHROPIC', saved);
  }
});

Deno.test('providerBudgetCapUsd - unset, zero and junk mean no cap', () => {
  const saved = Deno.env.get('AI_BUDGET_USD_OPENAI');
  try {
    for (const raw of [undefined, '', '0', '-5', 'abc']) {
      if (raw === undefined) Deno.env.delete('AI_BUDGET_USD_OPENAI');
      else Deno.env.set('AI_BUDGET_USD_OPENAI', raw);
      assertEquals(providerBudgetCapUsd('openai'), null);
    }
    Deno.env.set('AI_BUDGET_USD_OPENAI', '12.5');
    assertEquals(providerBudgetCapUsd('openai'), 12.5);
  } finally {
    if (saved === undefined) Deno.env.delete('AI_BUDGET_USD_OPENAI');
    else Deno.env.set('AI_BUDGET_USD_OPENAI', saved);
  }
});

const notConfigured = () => new AiProviderError('gemini', 'not_configured', 'none');

Deno.test('runChain - a provider over its cap is skipped before the call', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, { anthropic: 10 }, async () => {
    const tried: string[] = [];
    const out = await runChain(
      [CLAUDE, GROQ],
      (s) => {
        tried.push(s.provider);
        return Promise.resolve(`answer from ${s.provider}`);
      },
      { deadlineMs: 30_000, pii: false, notConfigured }
    );
    assertEquals(tried, ['groq']);
    assertEquals([out.step.provider, out.fallbackUsed], ['groq', true]);
  });
});

Deno.test(
  'runChain - every provider over its cap fails with quota_exhausted, no call made',
  async () => {
    await withBudget(
      { AI_BUDGET_USD_ANTHROPIC: '10', AI_BUDGET_USD_OPENAI: '10' },
      { anthropic: 10, openai: 11 },
      async () => {
        let called = false;
        const err = await assertRejects(
          () =>
            runChain(
              [CLAUDE, OPENAI],
              () => {
                called = true;
                return Promise.resolve('x');
              },
              { deadlineMs: 30_000, pii: false, notConfigured }
            ),
          AiProviderError
        );
        assertEquals([err.code, called], ['quota_exhausted', false]);
      }
    );
  }
);

Deno.test('runChain - a failed spend read does not stop the chain', async () => {
  await withBudget(
    { AI_BUDGET_USD_ANTHROPIC: '10' },
    {
      anthropic: new Error('db down'),
    },
    async () => {
      const out = await runChain([CLAUDE, GROQ], (s) => Promise.resolve(s.provider), {
        deadlineMs: 30_000,
        pii: false,
        notConfigured,
      });
      assertEquals(out.step.provider, 'anthropic');
    }
  );
});

Deno.test(
  'metering - an unbilled call adds its cost to the answering provider rollup',
  async () => {
    const keys = [
      'ANTHROPIC_API_KEY',
      'AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY',
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
    ];
    const saved = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
    const realFetch = globalThis.fetch;
    const rpcs: { url: string; body: Record<string, unknown> }[] = [];
    Deno.env.set('ANTHROPIC_API_KEY', 'sk-ant-test');
    Deno.env.set('AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY', 'anthropic');
    Deno.env.set('SUPABASE_URL', 'http://supabase.test');
    Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
    resetBreakersForTests();
    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/rest/v1/rpc/')) {
        rpcs.push({ url, body: JSON.parse(String(init?.body)) });
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      return Promise.resolve(
        Response.json({
          type: 'message',
          content: [{ type: 'text', text: 'ok' }],
          usage: { input_tokens: 1_000_000, output_tokens: 0 },
        })
      );
    }) as typeof fetch;
    try {
      await generateText({
        feature: 'ai_integration_verify',
        prompt: { id: 'budget_test', version: '2026-12-21.1' },
        system: '',
        user: 'hi',
        billing: { organizationId: null, mode: 'none' },
      });
      assertEquals(rpcs.length, 1);
      assertEquals(rpcs[0].url.endsWith('/rpc/increment_ai_provider_usage_daily'), true);
      assertEquals(rpcs[0].body.p_provider, 'anthropic');
      assertEquals(rpcs[0].body.p_call_count, 1);
      assertEquals((rpcs[0].body.p_cost_usd as number) > 0, true);
    } finally {
      globalThis.fetch = realFetch;
      for (const k of keys) {
        const v = saved[k];
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    }
  }
);

Deno.test(
  'recordProviderSpend - a rollup write that hangs gives up and a free tier writes nothing',
  async () => {
    const keys = ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
    const saved = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
    const realFetch = globalThis.fetch;
    let writes = 0;
    Deno.env.set('SUPABASE_URL', 'http://supabase.test');
    Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
    resetProviderBudgetForTests();
    setProviderBudgetTimeoutForTests(20);
    globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => {
      writes += 1;
      return new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    }) as typeof fetch;
    try {
      await recordProviderSpend('groq', 1);
      await recordProviderSpend('gemini', 1);
      assertEquals(writes, 0);
      await assertRejects(() => recordProviderSpend('anthropic', 1), Error, 'timed out');
      assertEquals(writes, 1);
    } finally {
      globalThis.fetch = realFetch;
      resetProviderBudgetForTests();
      for (const k of keys) {
        const v = saved[k];
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    }
  }
);

Deno.test('stepsWithinBudget - rows that add up to the cap exactly skip the provider', async () => {
  const keys = ['AI_BUDGET_USD_OPENAI', 'SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'];
  const saved = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
  const realFetch = globalThis.fetch;
  Deno.env.set('AI_BUDGET_USD_OPENAI', '0.8');
  Deno.env.set('SUPABASE_URL', 'http://supabase.test');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
  resetProviderBudgetForTests();
  globalThis.fetch = (() =>
    Promise.resolve(Response.json([{ cost_usd: 0.7 }, { cost_usd: 0.1 }]))) as typeof fetch;
  try {
    assertEquals(providersOf(await stepsWithinBudget([OPENAI, GROQ])), ['groq']);
  } finally {
    globalThis.fetch = realFetch;
    resetProviderBudgetForTests();
    for (const k of keys) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});

Deno.test(
  'metering - an empty paid answer that reports usage still adds its cost before failover',
  async () => {
    const keys = [
      'ANTHROPIC_API_KEY',
      'OPENAI_API_KEY',
      'AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY',
      'SUPABASE_URL',
      'SUPABASE_SERVICE_ROLE_KEY',
    ];
    const saved = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
    const realFetch = globalThis.fetch;
    const rpcs: Record<string, unknown>[] = [];
    Deno.env.set('ANTHROPIC_API_KEY', 'sk-ant-test');
    Deno.env.set('OPENAI_API_KEY', 'sk-openai-test');
    Deno.env.set('AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY', 'anthropic,openai');
    Deno.env.set('SUPABASE_URL', 'http://supabase.test');
    Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
    resetProviderBudgetForTests();
    resetBreakersForTests();
    globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('/rest/v1/rpc/')) {
        rpcs.push(JSON.parse(String(init?.body)));
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (url.includes('anthropic')) {
        return Promise.resolve(
          Response.json({
            type: 'message',
            content: [],
            usage: { input_tokens: 1_000_000, output_tokens: 0 },
          })
        );
      }
      return Promise.resolve(
        Response.json({
          choices: [{ message: { content: 'ok' } }],
          usage: { prompt_tokens: 1_000_000, completion_tokens: 0 },
        })
      );
    }) as typeof fetch;
    try {
      const out = await generateText({
        feature: 'ai_integration_verify',
        prompt: { id: 'budget_test', version: '2026-12-21.1' },
        system: '',
        user: 'hi',
        billing: { organizationId: null, mode: 'none' },
      });
      assertEquals(out.provider, 'openai');
      assertEquals(
        rpcs.map((r) => [r.p_provider, r.p_call_count, (r.p_cost_usd as number) > 0]),
        [
          ['anthropic', 1, true],
          ['openai', 1, true],
        ]
      );
    } finally {
      globalThis.fetch = realFetch;
      resetProviderBudgetForTests();
      for (const k of keys) {
        const v = saved[k];
        if (v === undefined) Deno.env.delete(k);
        else Deno.env.set(k, v);
      }
    }
  }
);

Deno.test("metering - a failed step's slow spend write does not delay the failover", async () => {
  const keys = [
    'ANTHROPIC_API_KEY',
    'OPENAI_API_KEY',
    'AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY',
    'SUPABASE_URL',
    'SUPABASE_SERVICE_ROLE_KEY',
  ];
  const saved = Object.fromEntries(keys.map((k) => [k, Deno.env.get(k)]));
  const realFetch = globalThis.fetch;
  Deno.env.set('ANTHROPIC_API_KEY', 'sk-ant-test');
  Deno.env.set('OPENAI_API_KEY', 'sk-openai-test');
  Deno.env.set('AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY', 'anthropic,openai');
  Deno.env.set('SUPABASE_URL', 'http://supabase.test');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'service-role-test');
  resetProviderBudgetForTests();
  resetBreakersForTests();
  setProviderBudgetTimeoutForTests(1_000);
  const written = () => new Response(null, { status: 204 });
  let finishSlowWrite: (() => void) | null = null;
  let failoverMs = Number.POSITIVE_INFINITY;
  const startedAt = Date.now();
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('/rest/v1/rpc/')) {
      if (JSON.parse(String(init?.body)).p_provider !== 'anthropic') {
        return Promise.resolve(written());
      }
      return new Promise<Response>((resolve) => {
        finishSlowWrite = () => resolve(written());
      });
    }
    if (url.includes('anthropic')) {
      return Promise.resolve(
        Response.json({
          type: 'message',
          content: [],
          usage: { input_tokens: 1_000, output_tokens: 0 },
        })
      );
    }
    failoverMs = Date.now() - startedAt;
    finishSlowWrite?.();
    return Promise.resolve(
      Response.json({
        choices: [{ message: { content: 'ok' } }],
        usage: { prompt_tokens: 1_000, completion_tokens: 0 },
      })
    );
  }) as typeof fetch;
  try {
    await generateText({
      feature: 'ai_integration_verify',
      prompt: { id: 'budget_test', version: '2026-12-21.1' },
      system: '',
      user: 'hi',
      billing: { organizationId: null, mode: 'none' },
    });
    assertEquals(failoverMs < 1_000, true, `failover took ${failoverMs} ms`);
  } finally {
    globalThis.fetch = realFetch;
    resetProviderBudgetForTests();
    for (const k of keys) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});

Deno.test('providerCycleSpend - spend and cap, or null when there is nothing to show', async () => {
  const now = Date.parse('2026-12-29T00:00:00Z');
  await withBudget(
    { AI_BUDGET_USD_ANTHROPIC: '190' },
    { anthropic: 12.4, openai: 3, opencode_go: 0, groq: new Error('down') },
    async () => {
      assertEquals(await providerCycleSpend('anthropic', now), {
        cycleStart: '2026-12-01',
        spentUsd: 12.4,
        capUsd: 190,
      });
      assertEquals((await providerCycleSpend('openai', now))?.capUsd, null);
      assertEquals(await providerCycleSpend('opencode_go', now), null);
      assertEquals(await providerCycleSpend('groq', now), null);
    }
  );
});

Deno.test('metering - a rejected spend write is captured and keeps the answer', async () => {
  const env = {
    ANTHROPIC_API_KEY: 'sk-ant-test',
    AI_CHAIN_OVERRIDE_AI_INTEGRATION_VERIFY: 'anthropic',
    SUPABASE_URL: 'http://supabase.test',
    SUPABASE_SERVICE_ROLE_KEY: 'service-role-test',
  };
  const saved = Object.fromEntries(Object.keys(env).map((k) => [k, Deno.env.get(k)]));
  const realFetch = globalThis.fetch;
  const realWarn = console.warn;
  const warnings: string[] = [];
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  resetProviderBudgetForTests();
  resetBreakersForTests();
  console.warn = (...args: unknown[]) => void warnings.push(args.map(String).join(' '));
  globalThis.fetch = ((input: string | URL | Request) =>
    Promise.resolve(
      String(input).includes('/rest/v1/rpc/')
        ? Response.json({ message: 'rollup down' }, { status: 500 })
        : Response.json({
            type: 'message',
            content: [{ type: 'text', text: 'ok' }],
            usage: { input_tokens: 1_000, output_tokens: 0 },
          })
    )) as typeof fetch;
  try {
    const out = await generateText({
      feature: 'ai_integration_verify',
      prompt: { id: 'budget_test', version: '2026-12-21.1' },
      system: '',
      user: 'hi',
      billing: { organizationId: null, mode: 'none' },
    });
    assertEquals(out.text, 'ok');
    // runAfterResponse logs this line, then captures the same error in Sentry.
    assertEquals(
      warnings.filter((w) => w.startsWith('[ai-provider-spend]') && w.includes('rollup down'))
        .length,
      1
    );
  } finally {
    globalThis.fetch = realFetch;
    console.warn = realWarn;
    resetProviderBudgetForTests();
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
});

Deno.test('runChain - a guest-data feature ignores a provider that may not see it', async () => {
  await withBudget({ AI_BUDGET_USD_ANTHROPIC: '10' }, { anthropic: 10 }, async () => {
    const err = await assertRejects(
      () =>
        runChain([step('opencode_go'), CLAUDE], () => Promise.resolve('x'), {
          deadlineMs: 5_000,
          pii: true,
          notConfigured,
        }),
      AiProviderError
    );
    assertEquals([err.provider, err.code], ['anthropic', 'quota_exhausted']);
  });
});
