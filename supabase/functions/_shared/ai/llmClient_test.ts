/**
 * AI gateway tests. `fetch` is stubbed (no network) and billing has no org, so nothing touches
 * the database — these cover transport + client behavior only.
 */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { z } from 'zod';

import { AI_FEATURES, getModelConfig } from '../aiModelRouter.ts';
import {
  AiOutputValidationError,
  AiProviderError,
  cacheKeyFor,
  generateStructured,
  generateText,
  parseModelJson,
  type LlmRequest,
} from './llmClient.ts';
import { isStepDown, resetBreakersForTests } from './chainRunner.ts';
import { backoffDelayMs, resetKeyRotationForTests } from './llmTransport.ts';

const realFetch = globalThis.fetch;
const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'OPENCODE_GO_API_KEY',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AI_RESPONSE_CACHE_DISABLED',
  ...AI_FEATURES.map((feature) => `AI_CHAIN_OVERRIDE_${feature.toUpperCase()}`),
];

type Call = { url: string; headers: Record<string, string>; body: Record<string, unknown> };

async function withEnv(env: Record<string, string>, fn: () => Promise<void>) {
  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, Deno.env.get(k)]));
  for (const k of ENV_KEYS) Deno.env.delete(k);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  resetKeyRotationForTests();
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

function stubFetch(handler: (call: Call, n: number) => Response | Promise<Response>): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : {},
    };
    calls.push(call);
    if (init?.signal?.aborted) throw init.signal.reason;
    return await handler(call, calls.length);
  }) as typeof fetch;
  return calls;
}

const geminiOk = (text: string) =>
  Response.json({
    candidates: [{ content: { parts: [{ text }] } }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
  });

const baseRequest: LlmRequest = {
  feature: 'marketing_caption',
  prompt: { id: 'test_prompt', version: '2026-09-24.1' },
  system: 'You write captions.',
  user: 'Write a caption.',
  billing: { organizationId: null },
};

Deno.test('generateText - sends key in header, systemInstruction, router model', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    const calls = stubFetch(() => geminiOk('Hello'));
    const result = await generateText(baseRequest);
    assertEquals(result.text, 'Hello');
    assertEquals(result.provider, 'gemini');
    assertEquals(result.inputTokens, 10);
    assertEquals(calls[0].headers['x-goog-api-key'], 'k1');
    assert(!calls[0].url.includes('key='), 'API key must not be in the URL');
    assertEquals(
      (calls[0].body.systemInstruction as { parts: Array<{ text: string }> }).parts[0].text,
      'You write captions.'
    );
  });
});

Deno.test('generateText - 403 on one key rotates to the next key without retrying it', async () => {
  await withEnv({ GEMINI_API_KEYS: 'bad,good' }, async () => {
    const calls = stubFetch((call) =>
      call.headers['x-goog-api-key'] === 'bad'
        ? Response.json({ error: { message: 'denied' } }, { status: 403 })
        : geminiOk('ok')
    );
    const result = await generateText(baseRequest);
    assertEquals(result.text, 'ok');
    assertEquals(calls.filter((c) => c.headers['x-goog-api-key'] === 'bad').length, 1);
  });
});

Deno.test('generateText - 400 fails fast without trying other keys', async () => {
  await withEnv({ GEMINI_API_KEYS: 'a,b' }, async () => {
    const calls = stubFetch(() =>
      Response.json({ error: { message: 'Invalid JSON payload' } }, { status: 400 })
    );
    const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
    assertEquals(err.code, 'bad_request');
    assertEquals(calls.length, 1);
  });
});

Deno.test('generateText - 429 retries the same key honoring retry-after', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    const calls = stubFetch((_c, n) =>
      n === 1
        ? new Response(JSON.stringify({ error: { message: 'slow down' } }), {
            status: 429,
            headers: { 'retry-after': '0' },
          })
        : geminiOk('after retry')
    );
    const result = await generateText(baseRequest);
    assertEquals(result.text, 'after retry');
    assertEquals(calls.length, 2);
  });
});

Deno.test('generateText - per-attempt timeout surfaces as AiProviderError(timeout)', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    globalThis.fetch = ((_input: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      })) as typeof fetch;
    const err = await assertRejects(
      () => generateText({ ...baseRequest, timeoutMs: 20 }),
      AiProviderError
    );
    assertEquals(err.code, 'timeout');
  });
});

Deno.test('generateText - caller abort stops immediately (no fallback)', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1', GROQ_API_KEY: 'g' }, async () => {
    const controller = new AbortController();
    controller.abort();
    stubFetch(() => geminiOk('never'));
    const err = await assertRejects(
      () => generateText({ ...baseRequest, signal: controller.signal }),
      AiProviderError
    );
    assertEquals(err.code, 'aborted');
  });
});

Deno.test('generateText - Gemini exhausted falls back to Groq and flags it', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1', GROQ_API_KEY: 'g1' }, async () => {
    const calls = stubFetch((call) =>
      call.url.includes('groq.com')
        ? Response.json({
            choices: [{ message: { content: 'from groq' } }],
            usage: { prompt_tokens: 3, completion_tokens: 2 },
          })
        : Response.json({ error: { message: 'down' } }, { status: 503 })
    );
    const result = await generateText(baseRequest);
    assertEquals(result.provider, 'groq');
    assertEquals(result.fallbackUsed, true);
    assertEquals(result.text, 'from groq');
    assertEquals(calls.at(-1)?.headers.Authorization, 'Bearer g1');
  });
});

Deno.test('generateText - Groq is skipped for PDFs (no vision support)', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1', GROQ_API_KEY: 'g1' }, async () => {
    const calls = stubFetch(() => Response.json({ error: { message: 'down' } }, { status: 500 }));
    await assertRejects(() =>
      generateText({
        ...baseRequest,
        feature: 'receipt_validation',
        user: [{ text: 'check' }, { inlineData: { mimeType: 'application/pdf', data: 'AA==' } }],
      })
    );
    assert(calls.every((c) => !c.url.includes('groq.com')));
  });
});

Deno.test('generateStructured - validates JSON and repairs once on schema failure', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    const calls = stubFetch((_c, n) =>
      n === 1 ? geminiOk('{"verdict":"maybe"}') : geminiOk('```json\n{"verdict":"valid"}\n```')
    );
    const result = await generateStructured({
      ...baseRequest,
      schema: z.object({ verdict: z.enum(['valid', 'invalid']) }),
      jsonSchema: { type: 'object', properties: { verdict: { type: 'string' } } },
    });
    assertEquals(result.data, { verdict: 'valid' });
    assertEquals(calls.length, 2);
    const repairText = JSON.stringify(calls[1].body.contents);
    assert(repairText.includes('did not match the required JSON schema'));
    assertEquals(
      (calls[0].body.generationConfig as Record<string, unknown>).responseMimeType,
      'application/json'
    );
  });
});

Deno.test('generateStructured - throws AiOutputValidationError after a failed repair', async () => {
  await withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    stubFetch(() => geminiOk('not json at all'));
    await assertRejects(
      () =>
        generateStructured({
          ...baseRequest,
          schema: z.object({ ok: z.boolean() }),
          jsonSchema: { type: 'object' },
        }),
      AiOutputValidationError
    );
  });
});

Deno.test('parseModelJson - plain, fenced and embedded JSON', () => {
  assertEquals(parseModelJson('{"a":1}'), { a: 1 });
  assertEquals(parseModelJson('```json\n{"a":2}\n```'), { a: 2 });
  assertEquals(parseModelJson('Sure! {"a":3} hope that helps'), { a: 3 });
  assertEquals(parseModelJson('nope'), undefined);
});

Deno.test('backoffDelayMs - honors retry-after and caps the wait', () => {
  assertEquals(backoffDelayMs(0, '2'), 2000);
  assertEquals(backoffDelayMs(0, '120'), 4000);
  const jittered = backoffDelayMs(1, null);
  assert(jittered >= 800 && jittered <= 4000);
});

Deno.test('cacheKeyFor - a chain override changes the response-cache key', async () => {
  const cached = { ...baseRequest, cache: {} };
  const parts = [{ text: 'Write a caption.' }];
  await withEnv({}, async () => {
    const defaultKey = await cacheKeyFor(cached, parts);
    assert(defaultKey);
    assertEquals(await cacheKeyFor(cached, parts), defaultKey);
    Deno.env.set('AI_CHAIN_OVERRIDE_MARKETING_CAPTION', 'anthropic');
    const overrideKey = await cacheKeyFor(cached, parts);
    assert(overrideKey && overrideKey !== defaultKey);
    Deno.env.set('AI_CHAIN_OVERRIDE_MARKETING_CAPTION', 'openai');
    assert((await cacheKeyFor(cached, parts)) !== overrideKey);
  });
});

Deno.test(
  'generateText - a pool with one rate-limited and one revoked key is rate limited, not auth',
  async () => {
    await withEnv({ GEMINI_API_KEYS: 'limited,revoked' }, async () => {
      stubFetch((call) =>
        call.headers['x-goog-api-key'] === 'limited'
          ? Response.json(
              { error: { message: 'Resource exhausted' } },
              { status: 429, headers: { 'retry-after': '0' } }
            )
          : Response.json({ error: { message: 'API key revoked' } }, { status: 403 })
      );
      const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
      assertEquals(err.code, 'rate_limited');
      const step = getModelConfig('marketing_caption').chain[0];
      assertEquals(isStepDown(step, Date.now() + 2 * 60_000), false);
    });
  }
);

Deno.test(
  'generateText - a pool with one project out of credits and one revoked key is quota_exhausted',
  async () => {
    await withEnv(
      { OPENAI_API_KEY: 'out-of-credit,revoked', AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai' },
      async () => {
        stubFetch((call) =>
          call.headers.Authorization === 'Bearer out-of-credit'
            ? Response.json(
                {
                  error: { message: 'You exceeded your current quota', code: 'insufficient_quota' },
                },
                { status: 429 }
              )
            : Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 })
        );
        const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
        assertEquals(err.code, 'quota_exhausted');
        const step = getModelConfig('marketing_caption').chain[0];
        assertEquals(isStepDown(step, Date.now() + 59 * 60_000), true);
      }
    );
  }
);

Deno.test(
  'generateText - an out-of-credit key stays the pool error behind a later rate limit and a revoked key',
  async () => {
    await withEnv(
      {
        OPENAI_API_KEY: 'out-of-credit,limited,revoked',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai',
      },
      async () => {
        stubFetch((call) => {
          if (call.headers.Authorization === 'Bearer out-of-credit') {
            return Response.json(
              { error: { message: 'You exceeded your current quota', code: 'insufficient_quota' } },
              { status: 429 }
            );
          }
          return call.headers.Authorization === 'Bearer limited'
            ? Response.json(
                { error: { message: 'Rate limit' } },
                { status: 429, headers: { 'retry-after': '0' } }
              )
            : Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 });
        });
        const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
        assertEquals(err.code, 'quota_exhausted');
      }
    );
  }
);

Deno.test(
  'generateText - a working key that failed transiently is not reported as out of credit',
  async () => {
    for (const keys of ['revoked,out-of-credit,broken', 'broken,out-of-credit,revoked']) {
      await withEnv(
        { OPENAI_API_KEY: keys, AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai' },
        async () => {
          stubFetch((call) => {
            if (call.headers.Authorization === 'Bearer out-of-credit') {
              return Response.json(
                {
                  error: { message: 'You exceeded your current quota', code: 'insufficient_quota' },
                },
                { status: 429 }
              );
            }
            return call.headers.Authorization === 'Bearer broken'
              ? Response.json(
                  { error: { message: 'Upstream error' } },
                  { status: 500, headers: { 'retry-after': '0' } }
                )
              : Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 });
          });
          const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
          assertEquals(err.code, 'provider_error', keys);
        }
      );
    }
  }
);

Deno.test(
  'generateText - a timeout outranks another transient failure in a pool with a revoked key',
  async () => {
    for (const keys of ['revoked,slow,broken', 'broken,slow,revoked']) {
      await withEnv(
        { OPENAI_API_KEY: keys, AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai' },
        async () => {
          globalThis.fetch = ((_input: unknown, init?: RequestInit) => {
            const auth = (init?.headers as Record<string, string>).Authorization;
            if (auth === 'Bearer slow') {
              return new Promise((_resolve, reject) => {
                init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
              });
            }
            return Promise.resolve(
              auth === 'Bearer broken'
                ? Response.json(
                    { error: { message: 'Upstream error' } },
                    { status: 500, headers: { 'retry-after': '0' } }
                  )
                : Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 })
            );
          }) as typeof fetch;
          const err = await assertRejects(
            () => generateText({ ...baseRequest, timeoutMs: 20 }),
            AiProviderError
          );
          assertEquals(err.code, 'timeout', keys);
        }
      );
    }
  }
);

Deno.test(
  'generateText - a key that fails transiently and then runs out of credit counts as out of credit',
  async () => {
    await withEnv(
      {
        OPENAI_API_KEY: 'revoked,flaky',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai',
      },
      async () => {
        let flakyCalls = 0;
        stubFetch((call) => {
          if (call.headers.Authorization === 'Bearer revoked') {
            return Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 });
          }
          return flakyCalls++ === 0
            ? Response.json(
                { error: { message: 'Upstream error' } },
                { status: 500, headers: { 'retry-after': '0' } }
              )
            : Response.json(
                {
                  error: { message: 'You exceeded your current quota', code: 'insufficient_quota' },
                },
                { status: 429 }
              );
        });
        const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
        assertEquals(err.code, 'quota_exhausted');
      }
    );
  }
);

Deno.test(
  'generateText - the pool error does not depend on which key the rotation tries last',
  async () => {
    await withEnv(
      {
        OPENAI_API_KEY: 'revoked,out-of-credit,limited',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai',
      },
      async () => {
        stubFetch((call) => {
          if (call.headers.Authorization === 'Bearer out-of-credit') {
            return Response.json(
              { error: { message: 'You exceeded your current quota', code: 'insufficient_quota' } },
              { status: 429 }
            );
          }
          return call.headers.Authorization === 'Bearer limited'
            ? Response.json(
                { error: { message: 'Rate limit' } },
                { status: 429, headers: { 'retry-after': '0' } }
              )
            : Response.json({ error: { message: 'Incorrect API key' } }, { status: 401 });
        });
        const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
        assertEquals(err.code, 'quota_exhausted');
      }
    );
  }
);

Deno.test('generateText - every key revoked trips the hour-long auth breaker', async () => {
  await withEnv({ GEMINI_API_KEYS: 'revoked1,revoked2' }, async () => {
    stubFetch(() => Response.json({ error: { message: 'API key revoked' } }, { status: 403 }));
    const err = await assertRejects(() => generateText(baseRequest), AiProviderError);
    assertEquals(err.code, 'auth');
    const step = getModelConfig('marketing_caption').chain[0];
    assertEquals(isStepDown(step, Date.now() + 59 * 60_000), true);
  });
});

Deno.test(
  'generateText - only free Gemini keys: credits-first features answer as before',
  async () => {
    for (const feature of [
      'import_column_map',
      'receipt_validation',
      'booking_ai_summary_guests',
      'booking_ai_summary_pets',
      'booking_ai_summary_pricing',
      'smart_pricing',
      'host_analytics',
    ] as const) {
      await withEnv({ GEMINI_API_KEYS: 'free1' }, async () => {
        const calls = stubFetch(() => geminiOk('Hello'));
        const result = await generateText({ ...baseRequest, feature });
        assertEquals(
          [result.provider, result.model, result.fallbackUsed],
          ['gemini', getModelConfig(feature).model, false],
          feature
        );
        assertEquals(
          calls.map((c) => [new URL(c.url).hostname, c.headers['x-goog-api-key']]),
          [['generativelanguage.googleapis.com', 'free1']],
          feature
        );
      });
    }
  }
);

/** What is recorded for one org-billed receipt check answered by `answer`. */
async function billedReceipt(keys: Record<string, string>, answer: () => Response) {
  let daily: Record<string, unknown> = {};
  let property: Record<string, unknown> = {};
  let event: Record<string, unknown> = {};
  await withEnv(
    { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test', ...keys },
    async () => {
      stubFetch(({ url, body }) => {
        if (!url.startsWith('https://db.test')) return answer();
        if (url.includes('/rpc/increment_ai_platform_usage_daily')) daily = body;
        if (url.includes('/rpc/increment_ai_platform_property_usage_daily')) property = body;
        if (url.includes('/ai_platform_usage_events')) event = body;
        // A small credit unit, so rounding up to whole credits hides no difference.
        return Response.json(
          url.includes('global_settings') ? [{ id: 1, credit_unit_usd: 0.000001 }] : []
        );
      });
      await generateText({
        ...baseRequest,
        feature: 'receipt_validation',
        system: 's'.repeat(1600),
        user: [
          { text: 't'.repeat(767) },
          { inlineData: { mimeType: 'image/jpeg', data: 'aGk=' } },
          { inlineData: { mimeType: 'image/jpeg', data: 'aGk=' } },
        ],
        billing: { organizationId: 'org-1', propertyId: 'property-1', quotaChecked: true },
      });
    }
  );
  return {
    credits: Number(daily.p_credits_consumed),
    costUsd: Number(daily.p_estimated_cost_usd),
    chargedUsd: {
      orgDay: daily.p_charged_cost_usd,
      propertyDay: property.p_charged_cost_usd,
      event: event.charged_cost_usd,
    },
    eventCostUsd: Number(event.estimated_cost_usd),
  };
}

Deno.test('generateText - an image-heavy receipt on Claude never costs a host more', async () => {
  const text = 'v'.repeat(260);
  // What Gemini counts for this request when each image is at its lowest rate.
  const gemini = await billedReceipt({ GEMINI_API_KEYS: 'free' }, () =>
    Response.json({
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 576 + 2 * 256, candidatesTokenCount: 84 },
    })
  );
  const claude = await billedReceipt({ ANTHROPIC_API_KEY: 'key' }, () =>
    Response.json({
      type: 'message',
      content: [{ type: 'text', text }],
      usage: { input_tokens: 4200, output_tokens: 125 },
    })
  );
  assertEquals(gemini.credits, 536);
  assertEquals([claude.costUsd, claude.eventCostUsd], [0.00965, 0.00965]);
  const everywhere = (usd: number) => ({ orgDay: usd, propertyDay: usd, event: usd });
  assertEquals(gemini.chargedUsd, everywhere(gemini.costUsd));
  assertEquals(claude.chargedUsd, everywhere(claude.credits / 1_000_000));
  assert(claude.credits > 0 && claude.credits <= gemini.credits, `${claude.credits} credits`);
});

Deno.test('generateText - a paid attempt that failed over is absorbed, not charged', async () => {
  const orgDay: Record<string, unknown>[] = [];
  const absorbed: Record<string, unknown>[] = [];
  await withEnv(
    {
      SUPABASE_URL: 'https://db.test',
      SUPABASE_SERVICE_ROLE_KEY: 'test',
      ANTHROPIC_API_KEY: 'key',
      OPENAI_API_KEY: 'key',
    },
    async () => {
      stubFetch(({ url, body }) => {
        if (url.includes('/rpc/increment_ai_platform_usage_daily')) orgDay.push(body);
        if (url.includes('/rpc/add_ai_platform_absorbed_cost')) absorbed.push(body);
        if (url.startsWith('https://db.test')) return Response.json([]);
        return url.includes('anthropic')
          ? Response.json({
              type: 'message',
              content: [],
              usage: { input_tokens: 1_000_000, output_tokens: 0 },
            })
          : Response.json({
              choices: [{ message: { content: 'ok' } }],
              usage: { prompt_tokens: 100, completion_tokens: 10 },
            });
      });
      const result = await generateText({
        ...baseRequest,
        feature: 'receipt_validation',
        billing: { organizationId: 'org-1', quotaChecked: true },
      });
      assertEquals(result.provider, 'openai');
    }
  );
  const claude = getModelConfig('receipt_validation').chain.find(
    (s) => s.provider === 'anthropic'
  )!;
  assertEquals(
    absorbed.map((row) => [row.p_organization_id, row.p_cost_usd]),
    [['org-1', claude.inputUsdPer1M]]
  );
  assertEquals(
    orgDay.map((row) => row.p_call_count),
    [1]
  );
});

for (const [pool, writes] of [
  ['gemini_paid', 1],
  ['gemini_free', 0],
] as const) {
  Deno.test(`generateText - an empty ${pool} answer adds ${writes} absorbed spend`, async () => {
    const absorbed: Record<string, unknown>[] = [];
    await withEnv(
      {
        SUPABASE_URL: 'https://db.test',
        SUPABASE_SERVICE_ROLE_KEY: 'test',
        GEMINI_API_KEY: 'key',
        GEMINI_API_KEYS: 'key',
        OPENAI_API_KEY: 'key',
        AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: `${pool},openai`,
      },
      async () => {
        stubFetch(({ url, body }) => {
          if (url.includes('/rpc/add_ai_platform_absorbed_cost')) absorbed.push(body);
          if (url.startsWith('https://db.test')) return Response.json([]);
          return url.includes('generativelanguage')
            ? Response.json({ candidates: [], usageMetadata: { promptTokenCount: 1_000_000 } })
            : Response.json({
                choices: [{ message: { content: 'ok' } }],
                usage: { prompt_tokens: 100, completion_tokens: 10 },
              });
        });
        const result = await generateText({
          ...baseRequest,
          feature: 'receipt_validation',
          billing: { organizationId: 'org-1', quotaChecked: true },
        });
        assertEquals(result.provider, 'openai');
      }
    );
    assertEquals(absorbed.filter((row) => Number(row.p_cost_usd) > 0).length, writes);
  });
}

for (const backup of ['answers', 'fails'] as const) {
  Deno.test(`generateText - absorbed spend is saved first when the backup ${backup}`, async () => {
    const order: string[] = [];
    await withEnv(
      {
        SUPABASE_URL: 'https://db.test',
        SUPABASE_SERVICE_ROLE_KEY: 'test',
        ANTHROPIC_API_KEY: 'key',
        OPENAI_API_KEY: 'key',
      },
      async () => {
        stubFetch(async ({ url }) => {
          if (url.includes('/rpc/add_ai_platform_absorbed_cost')) {
            await new Promise((resolve) => setTimeout(resolve, 100));
            order.push('saved');
          }
          if (url.startsWith('https://db.test')) return Response.json([]);
          if (url.includes('anthropic')) {
            return Response.json({
              type: 'message',
              content: [],
              usage: { input_tokens: 1_000, output_tokens: 0 },
            });
          }
          order.push('backup called');
          return backup === 'answers'
            ? Response.json({
                choices: [{ message: { content: 'ok' } }],
                usage: { prompt_tokens: 100, completion_tokens: 10 },
              })
            : new Response('bad request', { status: 400 });
        });
        await generateText({
          ...baseRequest,
          feature: 'receipt_validation',
          billing: { organizationId: 'org-1', quotaChecked: true },
        }).then(
          () => order.push('answers'),
          () => order.push('fails')
        );
      }
    );
    assertEquals(order, ['backup called', 'saved', backup]);
  });
}

Deno.test(
  'generateText - a stuck absorbed spend write holds the answer 2 seconds at most',
  async () => {
    let finishWrite = () => {};
    const calls = { absorbed: 0 };
    let waitedMs = 0;
    await withEnv(
      {
        SUPABASE_URL: 'https://db.test',
        SUPABASE_SERVICE_ROLE_KEY: 'test',
        ANTHROPIC_API_KEY: 'key',
        OPENAI_API_KEY: 'key',
      },
      async () => {
        stubFetch(({ url }) => {
          if (url.includes('/rpc/add_ai_platform_absorbed_cost')) {
            calls.absorbed += 1;
            return new Promise<Response>((resolve) => {
              finishWrite = () => resolve(Response.json(null));
            });
          }
          if (url.startsWith('https://db.test')) return Response.json([]);
          return url.includes('anthropic')
            ? Response.json({
                type: 'message',
                content: [],
                usage: { input_tokens: 1_000, output_tokens: 0 },
              })
            : Response.json({
                choices: [{ message: { content: 'ok' } }],
                usage: { prompt_tokens: 100, completion_tokens: 10 },
              });
        });
        const giveUp = setTimeout(() => finishWrite(), 4_000);
        const startedAt = Date.now();
        const result = await generateText({
          ...baseRequest,
          feature: 'receipt_validation',
          billing: { organizationId: 'org-1', quotaChecked: true },
        });
        waitedMs = Date.now() - startedAt;
        clearTimeout(giveUp);
        finishWrite();
        assertEquals(result.text, 'ok');
      }
    );
    assertEquals(calls.absorbed, 1);
    assert(waitedMs >= 1_900 && waitedMs < 3_000, `waited ${waitedMs} ms`);
  }
);
