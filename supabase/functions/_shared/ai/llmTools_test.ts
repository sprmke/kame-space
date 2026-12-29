/**
 * Tool-calling gateway tests. `fetch` is stubbed (no network) and billing has no org, so nothing
 * touches the database.
 */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { z } from 'zod';

import { enforceChainOverrides } from '../aiModelRouter.ts';
import { resetBreakersForTests } from './chainRunner.ts';
import { generateStructuredViaTool, generateWithTools, type LlmToolRequest } from './llmTools.ts';
import { AiProviderError, resetKeyRotationForTests } from './llmTransport.ts';

const realFetch = globalThis.fetch;

const KEY_ENVS = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEYS',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'OPENCODE_GO_API_KEY',
];

/** Runs `fn` with only the given provider keys set (default: one paid Gemini key). */
async function withKeys(keys: Record<string, string>, fn: () => Promise<void>) {
  const saved = Object.fromEntries(KEY_ENVS.map((name) => [name, Deno.env.get(name)]));
  for (const name of KEY_ENVS) Deno.env.delete(name);
  // The tool loop follows a chain override in evals only, and these tests use one as evals do.
  enforceChainOverrides(true);
  for (const [name, value] of Object.entries(keys)) Deno.env.set(name, value);
  resetKeyRotationForTests();
  resetBreakersForTests();
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    enforceChainOverrides(false);
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
}

const withGemini = (fn: () => Promise<void>) => withKeys({ GEMINI_API_KEY: 'k1' }, fn);

const noCall = () =>
  Response.json({
    candidates: [{ content: { parts: [{ text: 'sorry' }] } }],
    usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 },
  });

const callEvent = (args: Record<string, unknown>) => ({
  candidates: [
    { content: { parts: [{ functionCall: { name: 'extract_structured_data', args } }] } },
  ],
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 4 },
});

const withCall = (args: Record<string, unknown>) => Response.json(callEvent(args));

const request = {
  feature: 'dashboard_assistant' as const,
  prompt: { id: 'test_structured', version: '2026-11-01.1' },
  system: 'Review.',
  user: 'Is this safe?',
  billing: { organizationId: null },
  jsonSchema: { type: 'object', properties: { ok: { type: 'boolean' } }, required: ['ok'] },
  schema: z.object({ ok: z.boolean() }),
};

Deno.test('structured tool call retries once when the model returns no call', async () => {
  await withGemini(async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.resolve(calls === 1 ? noCall() : withCall({ ok: true }));
    }) as typeof fetch;
    const result = await generateStructuredViaTool(request);
    assertEquals(calls, 2);
    assertEquals(result.data, { ok: true });
  });
});

Deno.test('structured tool call retries once on malformed arguments', async () => {
  await withGemini(async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.resolve(calls === 1 ? withCall({ ok: 'yes' }) : withCall({ ok: false }));
    }) as typeof fetch;
    const result = await generateStructuredViaTool(request);
    assertEquals(calls, 2);
    assertEquals(result.data, { ok: false });
  });
});

Deno.test(
  'structured tool call gives up after the second bad answer (fails closed upstream)',
  async () => {
    await withGemini(async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls++;
        return Promise.resolve(noCall());
      }) as typeof fetch;
      const result = await generateStructuredViaTool(request);
      assertEquals(calls, 2);
      assertEquals(result.data, null);
    });
  }
);

Deno.test('a good first answer costs a single call', async () => {
  await withGemini(async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.resolve(withCall({ ok: true }));
    }) as typeof fetch;
    const result = await generateStructuredViaTool(request);
    assertEquals(calls, 1);
    assert(result.data?.ok);
  });
});

Deno.test(
  'generateWithTools falls back to a different Gemini model on a retryable provider error',
  async () => {
    await withGemini(async () => {
      let calls = 0;
      globalThis.fetch = ((url: string) => {
        calls++;
        if (String(url).includes('gemini-3.1-flash-lite')) {
          return Promise.resolve(
            new Response(JSON.stringify({ error: { message: 'high demand' } }), { status: 503 })
          );
        }
        return Promise.resolve(
          Response.json({
            candidates: [{ content: { parts: [{ text: 'ok from fallback' }] } }],
            usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
          })
        );
      }) as typeof fetch;
      const result = await generateWithTools({
        feature: 'inbox_suggest',
        prompt: { id: 'test_fallback', version: '1' },
        system: 'You are helpful.',
        user: 'Hi',
        toolMode: 'auto',
        billing: { organizationId: null },
      });
      assertEquals(result.text, 'ok from fallback');
      assertEquals(result.model, 'gemini-2.5-flash');
      assert(calls >= 3, `expected the primary model retried then a fallback call, got ${calls}`);
    });
  }
);

Deno.test(
  'generateWithTools echoes a real thought_signature exactly and leaves a same-round ' +
    'functionCall that Gemini returned without one bare - fabricating a signature next to a ' +
    'real one is REJECTED on the next round (live: "Corrupted thought signature", ' +
    'gemini-3.5-flash-lite - see docs/workflow/in-progress/agentic-ai-assistants.md)',
  async () => {
    await withGemini(async () => {
      globalThis.fetch = (() =>
        Promise.resolve(
          Response.json({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      functionCall: { name: 'get_property_facts', args: {} },
                      thoughtSignature: 'sig-1',
                    },
                    // Gemini does not guarantee a signature on every call of a multi-call turn —
                    // only the first is reliably signed.
                    { functionCall: { name: 'get_parking_facts', args: {} } },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
          })
        )) as typeof fetch;
      const result = await generateWithTools({
        feature: 'inbox_suggest',
        prompt: { id: 'test_thought_sig', version: '1' },
        system: 'You are helpful.',
        user: 'Is there parking, and what time is check-in?',
        toolMode: 'auto',
        billing: { organizationId: null },
      });
      assertEquals(result.modelParts?.length, 2);
      assertEquals(result.modelParts?.[0]?.thoughtSignature, 'sig-1');
      assert(
        !result.modelParts?.[1] || !('thoughtSignature' in result.modelParts[1]),
        `the unsigned second call must stay bare, not get a fabricated signature, got ${JSON.stringify(result.modelParts?.[1])}`
      );
    });
  }
);

Deno.test(
  'generateWithTools falls back to the skip-validation signature only when NO part in ' +
    'the round got a real one, so echoing it back next round is never rejected as missing ' +
    '(live: "Function call is missing a thought_signature", gemini-2.5-flash)',
  async () => {
    await withGemini(async () => {
      globalThis.fetch = (() =>
        Promise.resolve(
          Response.json({
            candidates: [
              { content: { parts: [{ functionCall: { name: 'get_property_facts', args: {} } }] } },
            ],
            usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
          })
        )) as typeof fetch;
      const result = await generateWithTools({
        feature: 'inbox_suggest',
        prompt: { id: 'test_thought_sig_missing', version: '1' },
        system: 'You are helpful.',
        user: 'Is there parking?',
        toolMode: 'auto',
        billing: { organizationId: null },
      });
      assertEquals(result.modelParts, [
        {
          functionCall: { name: 'get_property_facts', args: {} },
          thoughtSignature: 'context_engineering_is_the_way_to_go',
        },
      ]);
    });
  }
);

Deno.test('generateWithTools never falls back for a non-retryable error', async () => {
  await withGemini(async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls++;
      return Promise.resolve(
        new Response(JSON.stringify({ error: { message: 'bad request' } }), { status: 400 })
      );
    }) as typeof fetch;
    await assertRejects(() =>
      generateWithTools({
        feature: 'inbox_suggest',
        prompt: { id: 'test_fallback_400', version: '1' },
        system: 'You are helpful.',
        user: 'Hi',
        toolMode: 'auto',
        billing: { organizationId: null },
      })
    );
    assertEquals(
      calls,
      1,
      'a 400 must fail fast: never retried on the same model, never falls back'
    );
  });
});

const lookup = {
  name: 'get_booking',
  description: 'Look up a booking.',
  parameters: { type: 'OBJECT', properties: { bookingId: { type: 'STRING' } } },
};

Deno.test('the tool loop fails over from a rate-limited Claude to OpenAI tool calls', async () => {
  await withKeys(
    { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' },
    async () => {
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,openai,gemini_paid');
      const urls: string[] = [];
      let openAiBody: Record<string, unknown> = {};
      globalThis.fetch = ((url: string, init?: RequestInit) => {
        urls.push(String(url));
        if (String(url).includes('anthropic')) {
          return Promise.resolve(
            Response.json(
              { type: 'error', error: { type: 'rate_limit_error', message: 'slow down' } },
              { status: 429 }
            )
          );
        }
        openAiBody = JSON.parse(String(init?.body));
        return Promise.resolve(
          Response.json({
            choices: [
              {
                message: {
                  content: null,
                  tool_calls: [
                    {
                      id: 'call_x',
                      type: 'function',
                      function: { name: 'get_booking', arguments: '{"bookingId":"B1"}' },
                    },
                  ],
                },
                finish_reason: 'tool_calls',
              },
            ],
            usage: { prompt_tokens: 700, completion_tokens: 20 },
          })
        );
      }) as typeof fetch;
      try {
        const result = await generateWithTools({
          feature: 'dashboard_assistant',
          prompt: { id: 'test_tools_failover', version: '1' },
          system: 'You help hosts.',
          user: 'Check B1',
          tools: [lookup],
          billing: { organizationId: null },
        });
        assertEquals(result.toolCalls, [{ name: 'get_booking', arguments: { bookingId: 'B1' } }]);
        assertEquals(result.model, 'gpt-5.4-mini');
        assert(urls.filter((u) => u.includes('anthropic')).length <= 2, 'one retry at most');
        assert(
          urls.every((u) => !u.includes('googleapis')),
          'Gemini is never called'
        );
        assertEquals((openAiBody.tools as unknown[]).length, 1);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    }
  );
});

Deno.test('a forced tool call never leaves Gemini', async () => {
  const keys = { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' };
  for (const override of ['', 'anthropic,openai,gemini_paid']) {
    await withKeys(keys, async () => {
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      const hosts = new Set<string>();
      globalThis.fetch = ((url: string) => {
        hosts.add(new URL(url).host);
        return Promise.resolve(Response.json({ error: { message: 'down' } }, { status: 503 }));
      }) as typeof fetch;
      try {
        await assertRejects(() => generateStructuredViaTool(request), AiProviderError);
        assertEquals([...hosts], ['generativelanguage.googleapis.com']);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

/** Runs `fn` and returns the `fallbackUsed` flags the gateway logged on success. */
async function loggedFallbacks(fn: () => Promise<unknown>): Promise<boolean[]> {
  const lines: string[] = [];
  const saved = { log: console.log, info: console.info };
  console.log = console.info = (...args: unknown[]) => lines.push(args.map(String).join(' '));
  try {
    await fn();
  } finally {
    Object.assign(console, saved);
  }
  return lines
    .filter((line) => line.includes('.success'))
    .map((line) => JSON.parse(line).meta.fallbackUsed);
}

Deno.test('fallbackUsed counts only steps this call could use', async () => {
  await withKeys(
    { ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1', OPENAI_API_KEY: 'o1' },
    async () => {
      globalThis.fetch = (() => Promise.resolve(withCall({ ok: true }))) as typeof fetch;
      assertEquals(await loggedFallbacks(() => generateStructuredViaTool(request)), [false]);
    }
  );
  await withGemini(async () => {
    globalThis.fetch = (() => Promise.resolve(withCall({ ok: true }))) as typeof fetch;
    assertEquals(await loggedFallbacks(() => generateStructuredViaTool(request)), [false]);
  });
});

Deno.test('deadlineMs caps a round: a hung Claude does not start OpenAI late', async () => {
  await withKeys({ ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1' }, async () => {
    Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,openai');
    const urls: string[] = [];
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      urls.push(String(url));
      return new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    }) as typeof fetch;
    const started = Date.now();
    try {
      await assertRejects(() =>
        generateWithTools({
          feature: 'dashboard_assistant',
          prompt: { id: 'test_deadline', version: '1' },
          system: 'You help hosts.',
          user: 'Hi',
          tools: [lookup],
          billing: { organizationId: null },
          deadlineMs: 1_200,
        })
      );
      assert(Date.now() - started < 5_000, 'stopped at the deadline');
      assert(urls.every((u) => u.includes('anthropic')));
    } finally {
      Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
    }
  });
});

Deno.test('a round over the OpenAI tool limit goes to the next step', async () => {
  const tools = Array.from({ length: 129 }, (_, i) => ({ ...lookup, name: `tool_${i}` }));
  const hosts = async (override?: string) => {
    const urls: string[] = [];
    await withKeys({ ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' }, () => {
      if (override) Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      globalThis.fetch = ((url: string) => {
        urls.push(new URL(url).host);
        return Promise.resolve(
          url.includes('googleapis')
            ? noCall()
            : Response.json({ error: { type: 'authentication_error' } }, { status: 401 })
        );
      }) as typeof fetch;
      return generateWithTools({
        feature: 'dashboard_assistant',
        prompt: { id: 'test_tool_limit', version: '1' },
        system: 'You help hosts.',
        user: 'Hi',
        tools,
        billing: { organizationId: null },
      }).then((result) => assertEquals(result.text, 'sorry'));
    }).finally(() => Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT'));
    return urls;
  };
  const gemini = 'generativelanguage.googleapis.com';
  assertEquals(await hosts('anthropic,openai,gemini_paid'), ['api.anthropic.com', gemini]);
  assertEquals(await hosts('openai,gemini_paid'), [gemini]);
});

Deno.test('the guest tool loop does not fall back to Groq', async () => {
  await withKeys({ GEMINI_API_KEY: 'g1', GROQ_API_KEY: 'q1' }, async () => {
    const urls: string[] = [];
    globalThis.fetch = ((url: string) => {
      urls.push(String(url));
      return Promise.resolve(Response.json({ error: { message: 'down' } }, { status: 503 }));
    }) as typeof fetch;
    await assertRejects(() =>
      generateWithTools({
        feature: 'inbox_auto_reply',
        prompt: { id: 'test_guest_tools', version: '1' },
        system: 'You help guests.',
        user: 'Is parking free?',
        tools: [lookup],
        billing: { organizationId: null },
      })
    );
    assert(urls.length > 0);
    assert(
      urls.every((u) => !u.includes('groq')),
      'Groq is not asked'
    );
  });
});

const textEvent = (text: string) => ({
  candidates: [{ content: { parts: [{ text }] } }],
  usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
});

const hostRequest = () => ({
  feature: 'dashboard_assistant' as const,
  prompt: { id: 'test_host', version: '1' },
  system: 'You help hosts.',
  user: 'Hi',
  tools: [lookup],
  billing: { organizationId: null },
});

Deno.test(
  'Claude gets its own message back in the next round, signed progress included',
  async () => {
    const claudeTurn = [
      { type: 'thinking', thinking: '', signature: 'signed' },
      { type: 'text', text: 'Checking.' },
      { type: 'tool_use', id: 'toolu_1', name: 'lookup', input: { id: 'B1' } },
    ];
    await withKeys({ ANTHROPIC_API_KEY: 'a1' }, async () => {
      const sent: Array<{ messages: unknown[] }> = [];
      globalThis.fetch = ((_url: string, init?: RequestInit) => {
        sent.push(JSON.parse(String(init?.body)));
        const content = sent.length === 1 ? claudeTurn : [{ type: 'text', text: 'All set.' }];
        return Promise.resolve(Response.json({ content }));
      }) as typeof fetch;
      const ask = { role: 'user' as const, parts: [{ text: 'Hi' }] };
      const first = await generateWithTools({ ...hostRequest(), history: [ask] });
      const history = [
        ask,
        { role: 'model' as const, parts: first.modelParts! },
        {
          role: 'user' as const,
          parts: [{ functionResponse: { name: 'lookup', response: { ok: true } } }],
        },
      ];
      await generateWithTools({ ...hostRequest(), history });
      assertEquals(sent[1].messages.slice(1), [
        { role: 'assistant', content: claudeTurn },
        {
          role: 'user',
          content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: '{"ok":true}' }],
        },
      ]);
      assert(!JSON.stringify(history).includes('signed'), 'Gemini would refuse the extra field');
    });
  }
);

Deno.test('a Claude that hangs leaves Gemini half of the time', async () => {
  await withKeys({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, async () => {
    const started = Date.now();
    let geminiAt = 0;
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      if (String(url).includes('googleapis')) {
        geminiAt = Date.now() - started;
        return Promise.resolve(Response.json(textEvent('All set.')));
      }
      return new Promise((_, reject) =>
        init?.signal?.addEventListener('abort', () => reject(init.signal!.reason))
      );
    }) as typeof fetch;
    const plain = hostRequest();
    Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
    const result = await generateWithTools({ ...plain, deadlineMs: 5_000 }).finally(() =>
      Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT')
    );
    assertEquals(result.text, 'All set.');
    assert(geminiAt < 3_000, `Gemini was asked after ${geminiAt} ms of 5000`);
  });
});

Deno.test('a blocked Gemini answer stands blank and asks no other provider', async () => {
  for (const answer of [
    { candidates: [{ finishReason: 'SAFETY' }] },
    { promptFeedback: { blockReason: 'OTHER' } },
  ]) {
    await withKeys({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, async () => {
      const urls: string[] = [];
      globalThis.fetch = ((url: string) => {
        urls.push(String(url));
        return Promise.resolve(Response.json(answer));
      }) as typeof fetch;
      const plain = hostRequest();
      const result = await generateWithTools(plain);
      assertEquals([result.text, result.toolCalls], [null, []]);
      assertEquals([urls.length, urls[0].includes('googleapis')], [1, true]);
    });
  }
});

Deno.test('a prompt Claude or OpenAI refuses ends the call and goes to nobody else', async () => {
  const claude = { content: [{ type: 'text', text: 'Sure, the' }], stop_reason: 'refusal' };
  const openai = { choices: [{ finish_reason: 'stop', message: { refusal: 'No.' } }] };
  for (const [override, answer] of [
    ['anthropic,openai,gemini_paid', claude],
    ['openai,anthropic,gemini_paid', openai],
  ] as const) {
    const keys = { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' };
    await withKeys(keys, async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(Response.json(answer));
      }) as typeof fetch;
      const plain = hostRequest();
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      try {
        const err = await assertRejects(() => generateWithTools(plain), AiProviderError);
        assertEquals([err.code, calls], ['refused', 1]);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

Deno.test('a Gemini answer nobody can read goes on until every model was asked', async () => {
  const cutOff = { content: [{ type: 'text', text: 'Half' }], stop_reason: 'max_tokens' };
  const done = { choices: [{ finish_reason: 'stop', message: { content: 'All set.' } }] };
  const nameless = { candidates: [{ content: { parts: [{ functionCall: { args: {} } }] } }] };
  const brokenCall = { candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL', content: {} }] };
  for (const gemini of [{}, { promptFeedback: {} }, { candidates: [] }, nameless, brokenCall]) {
    const keys = { GEMINI_API_KEY: 'g1', ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1' };
    await withKeys(keys, async () => {
      const hosts: string[] = [];
      globalThis.fetch = ((url: string) => {
        hosts.push(new URL(String(url)).host.split('.').at(-2) ?? '');
        const answer = [gemini, cutOff, done][hosts.length - 1];
        return Promise.resolve(Response.json(answer));
      }) as typeof fetch;
      const plain = hostRequest();
      assertEquals((await generateWithTools(plain)).text, 'All set.');
      assertEquals(hosts, ['googleapis', 'anthropic', 'openai']);
    });
  }
});

Deno.test('a broken Gemini body stands blank when no other model can read the file', async () => {
  await withKeys({ GEMINI_API_KEY: 'g1', OPENAI_API_KEY: 'o1' }, async () => {
    const hosts: string[] = [];
    globalThis.fetch = ((url: string) => {
      hosts.push(new URL(String(url)).host);
      return Promise.resolve(Response.json({}));
    }) as typeof fetch;
    const plain = hostRequest();
    const inlineData = { mimeType: 'application/pdf', data: 'QQ==' };
    const history = [{ role: 'user' as const, parts: [{ inlineData }] }];
    const result = await generateWithTools({ ...plain, history });
    assertEquals([result.text, result.toolCalls], [null, []]);
    assertEquals(hosts, ['generativelanguage.googleapis.com']);
  });
});

Deno.test('an outage with an odd error body still goes to the next provider', async () => {
  const done = { choices: [{ finish_reason: 'stop', message: { content: 'All set.' } }] };
  for (const body of [null, { error: null }, { error: 'down' }, { error: { message: 7 } }]) {
    await withKeys({ GEMINI_API_KEY: 'g1', OPENAI_API_KEY: 'o1' }, async () => {
      globalThis.fetch = ((url: string) =>
        Promise.resolve(
          url.includes('openai') ? Response.json(done) : Response.json(body, { status: 503 })
        )) as typeof fetch;
      const plain = hostRequest();
      assertEquals((await generateWithTools(plain)).text, 'All set.');
    });
  }
});

Deno.test('while Flash-Lite is down, the guest tool loop starts on its retry model', async () => {
  await withKeys({ GEMINI_API_KEY: 'g1' }, async () => {
    const models: string[] = [];
    globalThis.fetch = ((url: string) => {
      models.push(/models\/([^:]+)/.exec(String(url))?.[1] ?? '');
      return Promise.resolve(
        models.at(-1) === 'gemini-3.1-flash-lite'
          ? Response.json({ error: { message: 'slow down' } }, { status: 429 })
          : Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] })
      );
    }) as typeof fetch;
    const plain = hostRequest();
    await generateWithTools({ ...plain, feature: 'inbox_suggest' });
    assertEquals(models.at(-1), 'gemini-2.5-flash');
    models.length = 0;
    await generateWithTools({ ...plain, feature: 'inbox_suggest' });
    assertEquals(models, ['gemini-2.5-flash']);
  });
});

Deno.test('a broken Gemini body on a forced call stands blank, as before', async () => {
  await withKeys({ GEMINI_API_KEY: 'g1', ANTHROPIC_API_KEY: 'a1' }, async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls += 1;
      return Promise.resolve(Response.json({}));
    }) as typeof fetch;
    const plain = hostRequest();
    const result = await generateWithTools({ ...plain, toolMode: 'any' });
    assertEquals([result.text, result.toolCalls, calls], [null, [], 1]);
  });
});

Deno.test('a Claude answer nobody can read goes to Gemini', async () => {
  for (const answer of [null, { content: 'text' }, { content: [null] }]) {
    await withKeys({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, async () => {
      globalThis.fetch = ((url: string) =>
        Promise.resolve(
          Response.json(String(url).includes('googleapis') ? textEvent('All set.') : answer)
        )) as typeof fetch;
      const plain = hostRequest();
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
      try {
        assertEquals((await generateWithTools(plain)).text, 'All set.');
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

for (const feature of ['dashboard_assistant', 'dashboard_assistant_complex'] as const) {
  Deno.test(`${feature}: Claude and OpenAI answer only when Gemini fails`, async () => {
    const gemini = 'generativelanguage.googleapis.com';
    const asked = async (down: string[]) => {
      const hosts: string[] = [];
      const keys = { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' };
      await withKeys(keys, async () => {
        globalThis.fetch = ((url: string) => {
          const { host } = new URL(url);
          if (hosts.at(-1) !== host) hosts.push(host);
          if (down.includes(host)) {
            return Promise.resolve(
              Response.json({ error: { type: 'authentication_error' } }, { status: 401 })
            );
          }
          return Promise.resolve(
            Response.json({
              ...textEvent('All set.'),
              content: [{ type: 'text', text: 'All set.' }],
              choices: [{ finish_reason: 'stop', message: { content: 'All set.' } }],
            })
          );
        }) as typeof fetch;
        const plain = hostRequest();
        assertEquals((await generateWithTools({ ...plain, feature })).text, 'All set.');
      });
      return hosts;
    };
    assertEquals(await asked([]), [gemini]);
    assertEquals(await asked([gemini]), [gemini, 'api.anthropic.com']);
    assertEquals(await asked([gemini, 'api.anthropic.com']), [
      gemini,
      'api.anthropic.com',
      'api.openai.com',
    ]);
  });
}

Deno.test('in an eval an override with no usable provider asks nobody else', async () => {
  const tools = Array.from({ length: 129 }, (_, i) => ({ ...lookup, name: `tool_${i}` }));
  const cases: Array<[string, Partial<LlmToolRequest>]> = [
    ['openai', { tools }],
    ['openai', { toolMode: 'any' }],
    ['groq', {}],
    ['nonsense', {}],
  ];
  for (const [override, extra] of cases) {
    const keys = { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' };
    await withKeys(keys, async () => {
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(Response.json(textEvent('Hi.')));
      }) as typeof fetch;
      const plain = hostRequest();
      try {
        const err = await assertRejects(
          () => generateWithTools({ ...plain, ...extra }),
          AiProviderError
        );
        assertEquals(err.code, 'not_configured');
        assertEquals(calls, 0);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

Deno.test('outside an eval the tool loop ignores a chain override', async () => {
  const keys = { GEMINI_API_KEY: 'g1', OPENAI_API_KEY: 'o1' };
  for (const feature of ['dashboard_assistant', 'inbox_auto_reply'] as const) {
    const name = `AI_CHAIN_OVERRIDE_${feature.toUpperCase()}`;
    await withKeys(keys, async () => {
      enforceChainOverrides(false);
      Deno.env.set(name, 'openai');
      globalThis.fetch = (() => Promise.resolve(Response.json(textEvent('Hi.')))) as typeof fetch;
      const plain = hostRequest();
      try {
        const result = await generateWithTools({ ...plain, feature });
        assertEquals(result.provider, 'gemini');
      } finally {
        Deno.env.delete(name);
      }
    });
  }
});

Deno.test('the first call of a round always carries a signature, signed text or not', async () => {
  await withGemini(async () => {
    const call = (name: string) => ({ functionCall: { name, args: {} } });
    globalThis.fetch = (() =>
      Promise.resolve(
        Response.json({
          candidates: [
            {
              content: {
                parts: [
                  { text: 'Hidden', thought: true },
                  { text: 'Checking.', thoughtSignature: 'sig-t' },
                  call('a'),
                  call('b'),
                ],
              },
            },
          ],
        })
      )) as typeof fetch;
    const plain = hostRequest();
    assertEquals((await generateWithTools(plain)).modelParts, [
      { text: 'Hidden', thought: true },
      { text: 'Checking.', thoughtSignature: 'sig-t' },
      { ...call('a'), thoughtSignature: 'context_engineering_is_the_way_to_go' },
      call('b'),
    ]);
  });
});

/** Credits, real cost and provider spend recorded for one org-billed round. */
async function billedRound(
  keys: Record<string, string>,
  answer: (url: string) => Response,
  feature: 'dashboard_assistant' | 'inbox_suggest' = 'dashboard_assistant'
) {
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  const saved = Object.keys(env).map((name) => [name, Deno.env.get(name)] as const);
  for (const [name, value] of Object.entries(env)) Deno.env.set(name, value);
  let daily: Record<string, unknown> = {};
  const spend: Array<[string, boolean]> = [];
  try {
    await withKeys(keys, async () => {
      globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (!url.startsWith('https://db.test')) return Promise.resolve(answer(url));
        const body = init?.body ? JSON.parse(String(init.body)) : {};
        if (url.includes('/rpc/increment_ai_platform_usage_daily')) daily = body;
        if (url.includes('/rpc/increment_ai_provider_usage_daily')) {
          spend.push([body.p_provider, body.p_cost_usd > 0]);
        }
        // A small credit unit, so rounding up to whole credits hides no difference.
        return Promise.resolve(
          Response.json(
            url.includes('global_settings') ? [{ id: 1, credit_unit_usd: 0.000001 }] : []
          )
        );
      }) as typeof fetch;
      await generateWithTools({
        feature,
        prompt: { id: 'test_tools_billing', version: '1' },
        system: 's'.repeat(2000),
        user: 'Check B1',
        tools: [lookup],
        billing: { organizationId: 'org-1', quotaChecked: true },
      });
    });
  } finally {
    for (const [name, value] of saved) {
      if (value === undefined) Deno.env.delete(name);
      else Deno.env.set(name, value);
    }
  }
  return {
    credits: Number(daily.p_credits_consumed),
    costUsd: Number(daily.p_estimated_cost_usd),
    spend: spend.sort(),
  };
}

const claudeAnswer = (content: unknown[]) =>
  Response.json({ type: 'message', content, usage: { input_tokens: 900, output_tokens: 60 } });

Deno.test('a tool round on Claude never costs a host more than on Gemini', async () => {
  const text = 'v'.repeat(100);
  // What Gemini counts for this request at about 4 characters per token.
  const gemini = await billedRound({ GEMINI_API_KEY: 'g1' }, () =>
    Response.json({
      candidates: [{ content: { parts: [{ text }] } }],
      usageMetadata: { promptTokenCount: 530, candidatesTokenCount: 30 },
    })
  );
  const claude = await billedRound({ ANTHROPIC_API_KEY: 'a1' }, () =>
    claudeAnswer([{ type: 'text', text }])
  );
  assert(claude.costUsd > gemini.costUsd, 'the platform pays the dearer price');
  assert(claude.credits > 0 && claude.credits <= gemini.credits, `${claude.credits} credits`);
});

Deno.test(
  'the dearer Gemini retry model never costs a host more on the guest tool loop',
  async () => {
    const usageMetadata = { promptTokenCount: 530, candidatesTokenCount: 30 };
    const answer = () =>
      Response.json({ candidates: [{ content: { parts: [{ text: 'ok' }] } }], usageMetadata });
    const first = await billedRound({ GEMINI_API_KEY: 'g1' }, answer, 'inbox_suggest');
    const retried = await billedRound(
      { GEMINI_API_KEY: 'g1' },
      (url) =>
        url.includes('gemini-3.1-flash-lite') ? new Response('{}', { status: 503 }) : answer(),
      'inbox_suggest'
    );
    assert(retried.costUsd > first.costUsd, 'the platform pays the dearer price');
    assertEquals(retried.credits, first.credits);
  }
);

for (const [name, broken] of [
  ['an empty', { content: [] }],
  ['an unreadable', { content: 7 }],
] as const) {
  Deno.test(`${name} Claude round still counts toward its spend before failing over`, async () => {
    Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
    const { spend } = await billedRound({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, (url) =>
      url.includes('anthropic')
        ? Response.json({
            type: 'message',
            ...broken,
            usage: { input_tokens: 900, output_tokens: 60 },
          })
        : noCall()
    ).finally(() => Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT'));
    // Gemini answered; it has no cap, so only Claude's spend is recorded.
    assertEquals(spend, [['anthropic', true]]);
  });
}
