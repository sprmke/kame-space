/**
 * Tool-calling gateway tests. `fetch` is stubbed (no network) and billing has no org, so nothing
 * touches the database.
 */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { z } from 'zod';

import { resetBreakersForTests } from './chainRunner.ts';
import {
  generateStructuredViaTool,
  generateWithTools,
  generateWithToolsStream,
  type LlmToolRequest,
} from './llmTools.ts';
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
  for (const [name, value] of Object.entries(keys)) Deno.env.set(name, value);
  resetKeyRotationForTests();
  resetBreakersForTests();
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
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

for (const override of ['anthropic,openai,gemini_paid', 'anthropic', 'anthropic,gemini_free']) {
  Deno.test(`a forced tool call stays on Gemini with the override ${override}`, async () => {
    await withKeys(
      { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' },
      async () => {
        Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
        const urls: string[] = [];
        globalThis.fetch = ((url: string) => {
          urls.push(String(url));
          return Promise.resolve(withCall({ ok: true }));
        }) as typeof fetch;
        try {
          const result = await generateStructuredViaTool(request);
          assertEquals(result.data, { ok: true });
          assert(
            urls.every((u) => u.includes('googleapis')),
            'only Gemini is asked'
          );
        } finally {
          Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
        }
      }
    );
  });
}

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
  assertEquals(await hosts('openai'), [gemini]);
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

const STOP_EVENT = { candidates: [{ finishReason: 'STOP' }] };

/** A Gemini SSE stream that sends `events`, then fails when `fail` is set. */
function sseResponse(events: unknown[], fail: boolean): Response {
  const encoder = new TextEncoder();
  const chunks = events.map((event) => encoder.encode(`data: ${JSON.stringify(event)}\n\n`));
  return new Response(
    new ReadableStream({
      pull(controller) {
        const chunk = chunks.shift();
        if (chunk) controller.enqueue(chunk);
        else if (fail) controller.error(new Error('connection reset'));
        else {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(STOP_EVENT)}\n\n`));
          controller.close();
        }
      },
    })
  );
}

const textEvent = (text: string) => ({
  candidates: [{ content: { parts: [{ text }] } }],
  usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 2 },
});

const streamRequest = (deltas: string[]) => ({
  feature: 'dashboard_assistant' as const,
  prompt: { id: 'test_stream', version: '1' },
  system: 'You help hosts.',
  user: 'Hi',
  tools: [lookup],
  billing: { organizationId: null },
  onTextDelta: (delta: string) => deltas.push(delta),
});

Deno.test(
  'a stream that fails after text reached the caller ends the call, no failover',
  async () => {
    await withKeys({ GEMINI_API_KEY: 'g1', GEMINI_API_KEYS: 'f1' }, async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls++;
        return Promise.resolve(sseResponse([textEvent('Your booking')], true));
      }) as typeof fetch;
      const deltas: string[] = [];
      await assertRejects(() => generateWithToolsStream(streamRequest(deltas)));
      assertEquals(deltas, ['Your booking']);
      assertEquals(calls, 1, 'no second provider or retry after the first streamed token');
    });
  }
);

Deno.test(
  'a stream that fails before any text retries the same step without streaming',
  async () => {
    await withGemini(async () => {
      const urls: string[] = [];
      globalThis.fetch = ((url: string) => {
        urls.push(String(url));
        return Promise.resolve(
          String(url).includes('streamGenerateContent')
            ? sseResponse([], true)
            : Response.json(textEvent('All set.'))
        );
      }) as typeof fetch;
      const deltas: string[] = [];
      const result = await generateWithToolsStream(streamRequest(deltas));
      assertEquals(result.text, 'All set.');
      assertEquals(deltas, []);
      assertEquals(urls.length, 2);
      assert(urls[1].includes(':generateContent'));
    });
  }
);

Deno.test('a streamed answer keeps every word of every event', async () => {
  await withGemini(async () => {
    globalThis.fetch = (() =>
      Promise.resolve(
        sseResponse([textEvent('Your booking'), textEvent(' is'), textEvent(' confirmed.')], false)
      )) as typeof fetch;
    const deltas: string[] = [];
    const result = await generateWithToolsStream(streamRequest(deltas));
    assertEquals(deltas, ['Your booking', ' is', ' confirmed.']);
    assertEquals(result.text, 'Your booking is confirmed.');
  });
});

Deno.test('a streamed call is kept when a later event has none', async () => {
  await withGemini(async () => {
    globalThis.fetch = (() =>
      Promise.resolve(
        sseResponse([textEvent('Checking.'), callEvent({ ok: true }), { usageMetadata: {} }], false)
      )) as typeof fetch;
    const deltas: string[] = [];
    const result = await generateWithToolsStream(streamRequest(deltas));
    assertEquals(deltas, ['Checking.']);
    assertEquals(result.toolCalls, [{ name: 'extract_structured_data', arguments: { ok: true } }]);
  });
});

const rawStream = (...chunks: string[]) => new Response(chunks.join('\n\n'));
const HALF = `data: ${JSON.stringify(textEvent('Your balance is'))}`;
const STREAM_ERROR = 'data: {"error":{"code":503,"message":"overloaded"}}';

for (const [name, chunks] of [
  ['an error event', [HALF, STREAM_ERROR]],
  ['half an event', [HALF, 'data: {"candidates":[{"content"']],
  ['no finish reason', [HALF]],
] as const) {
  Deno.test(`a stream that ends with ${name} is not saved as the answer`, async () => {
    await withGemini(async () => {
      globalThis.fetch = (() => Promise.resolve(rawStream(...chunks))) as typeof fetch;
      const deltas: string[] = [];
      await assertRejects(() => generateWithToolsStream(streamRequest(deltas)), AiProviderError);
      assertEquals(deltas, ['Your balance is']);
    });
  });
}

Deno.test('a stream with an error or nothing before any text is asked again', async () => {
  for (const chunks of [[STREAM_ERROR], []]) {
    await withGemini(async () => {
      globalThis.fetch = ((url: string) =>
        Promise.resolve(
          String(url).includes('streamGenerateContent')
            ? rawStream(...chunks)
            : Response.json(textEvent('All set.'))
        )) as typeof fetch;
      assertEquals((await generateWithToolsStream(streamRequest([]))).text, 'All set.');
    });
  }
});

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
    const { onTextDelta: _, ...plain } = streamRequest([]);
    Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
    const result = await generateWithTools({ ...plain, deadlineMs: 5_000 }).finally(() =>
      Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT')
    );
    assertEquals(result.text, 'All set.');
    assert(geminiAt < 3_000, `Gemini was asked after ${geminiAt} ms of 5000`);
  });
});

Deno.test('a blank or refused answer stands and asks no other provider', async () => {
  const claude = { content: [{ type: 'text', text: 'Sure, the' }], stop_reason: 'refusal' };
  const openai = { choices: [{ finish_reason: 'stop', message: { refusal: 'No.' } }] };
  const cases: Array<[string, string, unknown]> = [
    ['gemini_paid,anthropic', 'googleapis', { candidates: [{ finishReason: 'SAFETY' }] }],
    ['gemini_paid,anthropic', 'googleapis', { promptFeedback: { blockReason: 'OTHER' } }],
    ['anthropic,openai', 'anthropic', claude],
    ['openai,anthropic', 'openai', openai],
  ];
  for (const [override, host, answer] of cases) {
    const keys = { ANTHROPIC_API_KEY: 'a1', OPENAI_API_KEY: 'o1', GEMINI_API_KEY: 'g1' };
    await withKeys(keys, async () => {
      const urls: string[] = [];
      globalThis.fetch = ((url: string) => {
        urls.push(String(url));
        return Promise.resolve(Response.json(answer));
      }) as typeof fetch;
      const { onTextDelta: _, ...plain } = streamRequest([]);
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      try {
        const result = await generateWithTools(plain);
        assertEquals([result.text, result.toolCalls], [null, []]);
        assertEquals([urls.length, urls[0].includes(host)], [1, true]);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

Deno.test('a Claude answer nobody can read goes to Gemini', async () => {
  for (const answer of [null, { content: 'text' }, { content: [null] }]) {
    await withKeys({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, async () => {
      globalThis.fetch = ((url: string) =>
        Promise.resolve(
          Response.json(String(url).includes('googleapis') ? textEvent('All set.') : answer)
        )) as typeof fetch;
      const { onTextDelta: _, ...plain } = streamRequest([]);
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
      try {
        assertEquals((await generateWithTools(plain)).text, 'All set.');
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

Deno.test(
  'a failed stream that is still open is closed before the round is asked again',
  async () => {
    await withGemini(async () => {
      let closed = false;
      globalThis.fetch = ((url: string) => {
        if (!String(url).includes('streamGenerateContent')) {
          assert(closed, 'asked again while the stream was open');
          return Promise.resolve(Response.json(textEvent('All set.')));
        }
        const body = new ReadableStream({
          start: (c) => c.enqueue(new TextEncoder().encode(`${STREAM_ERROR}\n\n`)),
          cancel: () => void (closed = true),
        });
        return Promise.resolve(new Response(body));
      }) as typeof fetch;
      assertEquals((await generateWithToolsStream(streamRequest([]))).text, 'All set.');
    });
  }
);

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
        const { onTextDelta: _, ...plain } = streamRequest([]);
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
      Deno.env.set('AI_CHAIN_OVERRIDE_STRICT', '1');
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(Response.json(textEvent('Hi.')));
      }) as typeof fetch;
      const { onTextDelta: _, ...plain } = streamRequest([]);
      try {
        const err = await assertRejects(
          () => generateWithTools({ ...plain, ...extra }),
          AiProviderError
        );
        assertEquals(err.code, 'not_configured');
        assertEquals(calls, 0);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_STRICT');
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
      }
    });
  }
});

Deno.test('an override with no usable provider falls back to the default chain', async () => {
  for (const override of ['anthropic', 'groq', 'openai,groq']) {
    await withKeys({ GEMINI_API_KEY: 'g1', GROQ_API_KEY: 'q1' }, async () => {
      Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', override);
      globalThis.fetch = (() => Promise.resolve(Response.json(textEvent('Hi.')))) as typeof fetch;
      const { onTextDelta: _, ...plain } = streamRequest([]);
      try {
        const result = await generateWithTools(plain);
        assert(result.model.startsWith('gemini'), override);
      } finally {
        Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT');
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
                parts: [{ text: 'Checking.', thoughtSignature: 'sig-t' }, call('a'), call('b')],
              },
            },
          ],
        })
      )) as typeof fetch;
    const { onTextDelta: _, ...plain } = streamRequest([]);
    assertEquals((await generateWithTools(plain)).modelParts, [
      { text: 'Checking.', thoughtSignature: 'sig-t' },
      { ...call('a'), thoughtSignature: 'context_engineering_is_the_way_to_go' },
      call('b'),
    ]);
  });
});

Deno.test('a stream that fails with only text the caller never saw is retried', async () => {
  await withGemini(async () => {
    globalThis.fetch = ((url: string) =>
      Promise.resolve(
        String(url).includes('streamGenerateContent')
          ? sseResponse([callEvent({ ok: true }), textEvent('Hidden')], true)
          : Response.json(textEvent('All set.'))
      )) as typeof fetch;
    const deltas: string[] = [];
    const result = await generateWithToolsStream(streamRequest(deltas));
    assertEquals(result.text, 'All set.');
    assertEquals(deltas, []);
  });
});

/** Credits, real cost and provider spend recorded for one org-billed round. */
async function billedRound(keys: Record<string, string>, answer: (url: string) => Response) {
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
        feature: 'dashboard_assistant',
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

Deno.test('an empty Claude round still counts toward its spend before failing over', async () => {
  Deno.env.set('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT', 'anthropic,gemini_paid');
  const { spend } = await billedRound({ ANTHROPIC_API_KEY: 'a1', GEMINI_API_KEY: 'g1' }, (url) =>
    url.includes('anthropic') ? claudeAnswer([]) : noCall()
  ).finally(() => Deno.env.delete('AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT'));
  // Gemini answered; it has no cap, so only Claude's spend is recorded.
  assertEquals(spend, [['anthropic', true]]);
});
