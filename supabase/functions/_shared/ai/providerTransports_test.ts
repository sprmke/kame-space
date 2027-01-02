/**
 * Per-provider transport tests through the gateway. `fetch` is stubbed with responses recorded
 * from each provider's API shape (no network), and billing has no org, so nothing touches the
 * database. `AI_CHAIN_OVERRIDE_<FEATURE>` forces the provider under test.
 */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';
import { z } from 'zod';

import { estimateTokenCostUsd, getModelConfig } from '../aiModelRouter.ts';
import { runTrendClassify } from '../marketingTrends/marketingTrendsClassify.ts';
import { resetBreakersForTests } from './chainRunner.ts';
import { AiProviderError, generateStructured, generateText, type LlmRequest } from './llmClient.ts';
import {
  chatCompletion,
  geminiRequest,
  openCodeSessionId,
  resetKeyRotationForTests,
} from './llmTransport.ts';
import { isPolicyRejection, mayBeRefusal } from './policyRefusal.ts';
import { DOCUMENT_VERDICT_JSON_SCHEMA } from './prompts/documentValidation.ts';
import { IDENTITY_EXTRACTION_JSON_SCHEMA } from './prompts/identityExtraction.ts';

const realFetch = globalThis.fetch;
const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'OPENCODE_GO_API_KEY',
  'OPENCODE_GO_BASE_URL',
  'OPENCODE_GO_MODEL',
  'AI_CHAIN_OVERRIDE_MARKETING_CAPTION',
  'AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION',
  'AI_CHAIN_OVERRIDE_SMART_PRICING',
  'AI_CHAIN_OVERRIDE_MARKETING_TRENDS_CLASSIFY',
  'AI_CHAIN_OVERRIDE_IDENTITY_EXTRACTION',
] as const;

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

function stubFetch(handler: (call: Call) => Response): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const call: Call = {
      url: String(input),
      headers: (init?.headers ?? {}) as Record<string, string>,
      body: init?.body ? JSON.parse(String(init.body)) : {},
    };
    calls.push(call);
    return Promise.resolve(handler(call));
  }) as typeof fetch;
  return calls;
}

const ANTHROPIC_OK = (text: string) => ({
  id: 'msg_01XFDUDYJgAACzvnptvVoYEL',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'text', text }],
  stop_reason: 'end_turn',
  stop_sequence: null,
  usage: { input_tokens: 42, output_tokens: 9 },
});
const ANTHROPIC_NO_CREDIT = {
  type: 'error',
  error: {
    type: 'invalid_request_error',
    message:
      'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.',
  },
};
const ANTHROPIC_OVERLOADED = {
  type: 'error',
  error: { type: 'overloaded_error', message: 'Overloaded' },
};

const OPENAI_OK = (text: string, model = 'gpt-5.4-nano') => ({
  id: 'chatcmpl-B9MHDbslfkBeAs8l4bebGdFOJ6PeG',
  object: 'chat.completion',
  created: 1797292800,
  model,
  choices: [
    {
      index: 0,
      message: { role: 'assistant', content: text, refusal: null },
      finish_reason: 'stop',
    },
  ],
  usage: { prompt_tokens: 40, completion_tokens: 8, total_tokens: 48 },
});
const OPENAI_NO_QUOTA = {
  error: {
    message: 'You exceeded your current quota, please check your plan and billing details.',
    type: 'insufficient_quota',
    param: null,
    code: 'insufficient_quota',
  },
};

const GEMINI_OK = (text: string) => ({
  candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }],
  usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
});

const caption: LlmRequest = {
  feature: 'marketing_caption',
  prompt: { id: 'test_prompt', version: '2026-12-20.1' },
  system: 'You write captions.',
  user: 'Write a caption.',
  billing: { organizationId: null },
};

const RECEIPT_IMAGE = { inlineData: { mimeType: 'image/png', data: 'iVBORw0KGgo=' } };
const RECEIPT_PDF = { inlineData: { mimeType: 'application/pdf', data: 'JVBERi0=' } };
const VERDICT = {
  verdict: 'valid',
  confidence: 0.9,
  summary: 'Clear receipt',
  has_amount: true,
  has_date: true,
  has_reference: true,
};
const verdictSchema = z.object({ verdict: z.string(), confidence: z.number() });

Deno.test('anthropic - Messages request shape, key header, usage', async () => {
  await withEnv(
    { ANTHROPIC_API_KEY: 'sk-ant-test', AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'anthropic' },
    async () => {
      const calls = stubFetch(() => Response.json(ANTHROPIC_OK('Sunny stay by the bay.')));
      const result = await generateText(caption);
      assertEquals(
        [result.text, result.provider, result.model],
        ['Sunny stay by the bay.', 'anthropic', 'claude-haiku-5-5']
      );
      assertEquals([result.inputTokens, result.outputTokens, result.fallbackUsed], [42, 9, false]);
      assertEquals(calls[0].url, 'https://api.anthropic.com/v1/messages');
      assertEquals(calls[0].headers['x-api-key'], 'sk-ant-test');
      assertEquals(calls[0].headers['anthropic-version'], '2023-06-01');
      assertEquals(calls[0].body, {
        model: 'claude-haiku-5-5',
        max_tokens: 256,
        system: 'You write captions.',
        messages: [{ role: 'user', content: [{ type: 'text', text: 'Write a caption.' }] }],
        thinking: { type: 'disabled' },
        output_config: { effort: 'low' },
      });
    }
  );
});

Deno.test('anthropic - image and PDF blocks, JSON schema output, Sonnet thinking off', async () => {
  await withEnv(
    { ANTHROPIC_API_KEY: 'sk-ant-test', AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: 'anthropic' },
    async () => {
      const calls = stubFetch(() => Response.json(ANTHROPIC_OK(JSON.stringify(VERDICT))));
      const result = await generateStructured({
        ...caption,
        feature: 'receipt_validation',
        user: [{ text: 'Check these.' }, RECEIPT_IMAGE, RECEIPT_PDF],
        schema: verdictSchema,
        jsonSchema: DOCUMENT_VERDICT_JSON_SCHEMA,
      });
      assertEquals(result.data, { verdict: 'valid', confidence: 0.9 });
      const body = calls[0].body as {
        model: string;
        thinking: unknown;
        messages: Array<{ content: unknown[] }>;
        output_config: { format: { type: string; schema: Record<string, unknown> } };
      };
      assertEquals(body.model, 'claude-sonnet-5-5');
      assertEquals(body.thinking, { type: 'between_tools' });
      assertEquals(body.messages[0].content, [
        { type: 'text', text: 'Check these.' },
        {
          type: 'image',
          source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' },
        },
        {
          type: 'document',
          source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' },
        },
      ]);
      assertEquals(body.output_config.format.type, 'json_schema');
      assertEquals(body.output_config.format.schema.additionalProperties, false);
      assert(!('temperature' in calls[0].body), 'Claude 5.5 models reject a temperature');
    }
  );
});

Deno.test(
  'anthropic - credit balance too low fails over at once and skips Claude next call',
  async () => {
    await withEnv(
      {
        ANTHROPIC_API_KEY: 'sk-ant-test',
        GEMINI_API_KEY: 'g1',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'anthropic,gemini_paid',
      },
      async () => {
        const calls = stubFetch((call) =>
          call.url.includes('anthropic.com')
            ? Response.json(ANTHROPIC_NO_CREDIT, { status: 400 })
            : Response.json(GEMINI_OK('from gemini'))
        );
        const first = await generateText(caption);
        assertEquals([first.provider, first.fallbackUsed], ['gemini', true]);
        assertEquals(calls.filter((c) => c.url.includes('anthropic.com')).length, 1);

        const second = await generateText(caption);
        assertEquals(second.provider, 'gemini');
        assertEquals(calls.filter((c) => c.url.includes('anthropic.com')).length, 1);
      }
    );
  }
);

Deno.test('anthropic - 529 overloaded is a provider error that fails over', async () => {
  await withEnv(
    {
      ANTHROPIC_API_KEY: 'sk-ant-test',
      OPENAI_API_KEY: 'sk-oa-test',
      AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'anthropic,openai',
    },
    async () => {
      stubFetch((call) =>
        call.url.includes('anthropic.com')
          ? new Response(JSON.stringify(ANTHROPIC_OVERLOADED), {
              status: 529,
              headers: { 'retry-after': '0' },
            })
          : Response.json(OPENAI_OK('from openai'))
      );
      const result = await generateText(caption);
      assertEquals([result.provider, result.text], ['openai', 'from openai']);
    }
  );
});

Deno.test(
  'openai - chat request shape, non-strict schema for optional fields, bearer key, usage',
  async () => {
    await withEnv(
      { OPENAI_API_KEY: 'sk-oa-test', AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: 'openai' },
      async () => {
        const calls = stubFetch(() =>
          Response.json(OPENAI_OK(JSON.stringify(VERDICT), 'gpt-5.4-mini'))
        );
        const result = await generateStructured({
          ...caption,
          feature: 'receipt_validation',
          user: [{ text: 'Check this.' }, RECEIPT_IMAGE],
          schema: verdictSchema,
          jsonSchema: DOCUMENT_VERDICT_JSON_SCHEMA,
        });
        assertEquals([result.provider, result.model], ['openai', 'gpt-5.4-mini']);
        assertEquals([result.inputTokens, result.outputTokens], [40, 8]);
        assertEquals(calls[0].url, 'https://api.openai.com/v1/chat/completions');
        assertEquals(calls[0].headers.Authorization, 'Bearer sk-oa-test');
        const body = calls[0].body as Record<string, unknown> & {
          response_format: { type: string; json_schema: { strict: boolean; schema: unknown } };
          messages: Array<{ role: string; content: unknown }>;
        };
        assertEquals(body.max_completion_tokens, 512);
        assertEquals(body.reasoning_effort, 'none');
        assert(!('temperature' in body) && !('max_tokens' in body));
        assertEquals(body.response_format.type, 'json_schema');
        assertEquals(body.response_format.json_schema.strict, false);
        assertEquals(body.messages[1].content, [
          { type: 'text', text: 'Check this.' },
          { type: 'image_url', image_url: { url: 'data:image/png;base64,iVBORw0KGgo=' } },
        ]);
      }
    );
  }
);

Deno.test(
  'openai - insufficient_quota is not retried and fails over to the next step',
  async () => {
    await withEnv(
      {
        OPENAI_API_KEY: 'sk-oa-test',
        GROQ_API_KEY: 'gq',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'openai,groq',
      },
      async () => {
        const calls = stubFetch((call) =>
          call.url.includes('openai.com')
            ? Response.json(OPENAI_NO_QUOTA, { status: 429 })
            : Response.json(OPENAI_OK('from groq'))
        );
        const result = await generateText(caption);
        assertEquals([result.provider, result.fallbackUsed], ['groq', true]);
        assertEquals(calls.filter((c) => c.url.includes('openai.com')).length, 1);
      }
    );
  }
);

Deno.test('openai - PDFs skip OpenAI (no PDF chat input)', async () => {
  await withEnv(
    {
      OPENAI_API_KEY: 'sk-oa-test',
      GEMINI_API_KEY: 'g1',
      AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: 'openai,gemini_paid',
    },
    async () => {
      const calls = stubFetch(() => Response.json(GEMINI_OK(JSON.stringify(VERDICT))));
      const result = await generateStructured({
        ...caption,
        feature: 'receipt_validation',
        user: [{ text: 'Check this.' }, RECEIPT_PDF],
        schema: verdictSchema,
        jsonSchema: DOCUMENT_VERDICT_JSON_SCHEMA,
      });
      assertEquals([result.provider, result.fallbackUsed], ['gemini', true]);
      assert(calls.every((c) => !c.url.includes('openai.com')));
    }
  );
});

Deno.test(
  'opencode_go - default OpenAI-compatible URL, ses_ session header, JSON mode',
  async () => {
    await withEnv(
      {
        OPENCODE_GO_API_KEY: 'oc_sk_test',
        OPENCODE_GO_MODEL: 'glm-test',
        AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go',
      },
      async () => {
        const calls = stubFetch(() => Response.json(OPENAI_OK('{"caption":"hi"}', 'glm-test')));
        const result = await generateText({
          ...caption,
          requestId: 'req-123',
          jsonSchema: { type: 'OBJECT', properties: { caption: { type: 'STRING' } } },
        });
        assertEquals([result.provider, result.model], ['opencode_go', 'glm-test']);
        assertEquals(calls[0].url, 'https://opencode.ai/inference/go/openai/v1/chat/completions');
        assertEquals(calls[0].headers.Authorization, 'Bearer oc_sk_test');
        assertEquals(calls[0].headers['x-opencode-session'], 'ses_req123');
        assertEquals(calls[0].body.response_format, { type: 'json_object' });
        assertEquals(calls[0].body.max_tokens, 256);
        assertEquals(calls[0].body.temperature, 0.2);
      }
    );
  }
);

Deno.test('opencode_go - text only: a call with an image has no step to run', async () => {
  await withEnv(
    {
      OPENCODE_GO_API_KEY: 'oc_sk_test',
      OPENCODE_GO_MODEL: 'glm-test',
      AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go',
    },
    async () => {
      const calls = stubFetch(() => Response.json(OPENAI_OK('never')));
      const err = await assertRejects(
        () => generateText({ ...caption, user: [{ text: 'Describe.' }, RECEIPT_IMAGE] }),
        AiProviderError
      );
      assertEquals(err.code, 'not_configured');
      assertEquals(calls.length, 0);
    }
  );
});

Deno.test('gemini - free pool first, paid key after the free pool fails', async () => {
  await withEnv({ GEMINI_API_KEYS: 'free1', GEMINI_API_KEY: 'paid' }, async () => {
    const calls = stubFetch((call) =>
      call.headers['x-goog-api-key'] === 'free1'
        ? Response.json({ error: { message: 'quota' } }, { status: 503 })
        : Response.json(GEMINI_OK('paid answer'))
    );
    const result = await generateText(caption);
    assertEquals([result.text, result.fallbackUsed], ['paid answer', true]);
    assertEquals(
      calls.map((c) => c.headers['x-goog-api-key']),
      ['free1', 'free1', 'paid']
    );
  });
});

Deno.test('gemini - a 400 falls over to Groq (another adapter)', async () => {
  await withEnv({ GEMINI_API_KEY: 'g1', GROQ_API_KEY: 'gq' }, async () => {
    stubFetch((call) =>
      call.url.includes('groq.com')
        ? Response.json(OPENAI_OK('from groq'))
        : Response.json({ error: { message: 'Invalid JSON payload' } }, { status: 400 })
    );
    const result = await generateText(caption);
    assertEquals([result.provider, result.fallbackUsed], ['groq', true]);
  });
});

Deno.test('groq - a 400 with no other adapter left stops the chain', async () => {
  await withEnv({ GROQ_API_KEY: 'gq', AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'groq' }, async () => {
    const calls = stubFetch(() =>
      Response.json({ error: { message: 'Invalid request' } }, { status: 400 })
    );
    const err = await assertRejects(() => generateText(caption), AiProviderError);
    assertEquals(err.code, 'bad_request');
    assertEquals(calls.length, 1);
  });
});

Deno.test('opencode_go - base URL env override, trailing slash trimmed', async () => {
  await withEnv(
    {
      OPENCODE_GO_API_KEY: 'oc_sk_test',
      OPENCODE_GO_BASE_URL: 'https://proxy.example/go/openai/v1/',
      OPENCODE_GO_MODEL: 'glm-test',
      AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go',
    },
    async () => {
      const calls = stubFetch(() => Response.json(OPENAI_OK('hi', 'glm-test')));
      await generateText(caption);
      assertEquals(calls[0].url, 'https://proxy.example/go/openai/v1/chat/completions');
      assert(calls[0].headers['x-opencode-session'].startsWith('ses_'));
    }
  );
});

Deno.test('openCodeSessionId - ses_ prefix, generated when no id is given', () => {
  assertEquals(openCodeSessionId('ses_abc'), 'ses_abc');
  assertEquals(openCodeSessionId('9f1c-22'), 'ses_9f1c22');
  assert(/^ses_[A-Za-z0-9]{32}$/.test(openCodeSessionId()));
});

Deno.test('opencode_go - a non-HTTPS base URL falls back to the default', async () => {
  await withEnv(
    {
      OPENCODE_GO_API_KEY: 'oc_sk_test',
      OPENCODE_GO_BASE_URL: 'http://proxy.example/go/openai/v1',
      OPENCODE_GO_MODEL: 'glm-test',
      AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go',
    },
    async () => {
      const calls = stubFetch(() => Response.json(OPENAI_OK('hi', 'glm-test')));
      await generateText(caption);
      await generateText(caption);
      assertEquals(
        calls.map((c) => c.url),
        Array(2).fill('https://opencode.ai/inference/go/openai/v1/chat/completions')
      );
    }
  );
});

Deno.test('transport - a retry wait never runs past the call deadline', async () => {
  await withEnv({}, async () => {
    const calls = stubFetch(() =>
      Response.json(
        { error: { message: 'slow down' } },
        { status: 429, headers: { 'retry-after': '4' } }
      )
    );
    const started = Date.now();
    const err = await assertRejects(
      () =>
        chatCompletion(
          'groq',
          ['gq'],
          {},
          {
            timeoutMs: 5_000,
            deadlineAt: started + 300,
          }
        ),
      AiProviderError
    );
    assertEquals([err.code, calls.length], ['rate_limited', 1]);
    assert(Date.now() - started < 1_000);
  });
});

Deno.test('metering - the result cost uses the answering step price', async () => {
  await withEnv({ GEMINI_API_KEY: 'g1', GROQ_API_KEY: 'gq' }, async () => {
    stubFetch((call) =>
      call.url.includes('groq.com')
        ? Response.json(OPENAI_OK('from groq'))
        : Response.json({ error: { message: 'down' } }, { status: 503 })
    );
    const result = await generateText(caption);
    const groq = getModelConfig('marketing_caption').chain.find((s) => s.provider === 'groq')!;
    assertEquals(result.provider, 'groq');
    assertEquals(result.estimatedCostUsd, estimateTokenCostUsd(groq, 40, 8));
  });
});

Deno.test('marketing trends - the run ledger cost is the answering provider price', async () => {
  await withEnv(
    { OPENAI_API_KEY: 'sk-oa-test', AI_CHAIN_OVERRIDE_MARKETING_TRENDS_CLASSIFY: 'openai' },
    async () => {
      stubFetch(() => Response.json(OPENAI_OK('{"topics":[{"key":"unknown"}]}')));
      const result = await runTrendClassify([], {});
      const config = getModelConfig('marketing_trends_classify');
      const openai = config.chain.find((s) => s.provider === 'openai')!;
      assertEquals(result.provider, 'openai');
      assertEquals(result.estimatedCostUsd, estimateTokenCostUsd(openai, 40, 8));
      assert(result.estimatedCostUsd !== estimateTokenCostUsd(config, 40, 8));
    }
  );
});

Deno.test(
  'anthropic - identity schema: nullable enum sent as anyOf, null answer parsed',
  async () => {
    await withEnv(
      { ANTHROPIC_API_KEY: 'sk-ant-test', AI_CHAIN_OVERRIDE_IDENTITY_EXTRACTION: 'anthropic' },
      async () => {
        const answer = { is_document: true, document_type: 'passport', sex: null, confidence: 0.8 };
        const calls = stubFetch(() => Response.json(ANTHROPIC_OK(JSON.stringify(answer))));
        const result = await generateStructured({
          ...caption,
          feature: 'identity_extraction',
          user: 'Synthetic test ID: name TEST PERSON, sex not shown.',
          schema: z.object({ sex: z.enum(['male', 'female']).nullable() }),
          jsonSchema: IDENTITY_EXTRACTION_JSON_SCHEMA,
        });
        const format = (
          calls[0].body.output_config as { format: { schema: Record<string, unknown> } }
        ).format;
        const props = format.schema.properties as Record<string, unknown>;
        assertEquals(props.sex, {
          anyOf: [{ type: 'string', enum: ['male', 'female'] }, { type: 'null' }],
        });
        assertEquals([result.provider, result.data.sex], ['anthropic', null]);
      }
    );
  }
);

/** A 200 whose body never finishes; the stream errors when the request signal fires. */
function stubHangingBody() {
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => {
    const signal = init?.signal;
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"choices":'));
        signal?.addEventListener('abort', () => controller.error(signal.reason), { once: true });
      },
    });
    return Promise.resolve(new Response(body, { status: 200 }));
  }) as typeof fetch;
}

Deno.test('transport - a 2xx body cut off by the attempt timeout is a timeout', async () => {
  await withEnv({}, async () => {
    stubHangingBody();
    const err = await assertRejects(
      () => chatCompletion('groq', ['gq'], {}, { timeoutMs: 50, attemptsPerKey: 1 }),
      AiProviderError
    );
    assertEquals(err.code, 'timeout');
  });
});

Deno.test('transport - a 2xx body cut off by the caller is aborted', async () => {
  await withEnv({}, async () => {
    stubHangingBody();
    const controller = new AbortController();
    setTimeout(() => controller.abort(), 20);
    const err = await assertRejects(
      () => chatCompletion('groq', ['gq'], {}, { timeoutMs: 5_000, signal: controller.signal }),
      AiProviderError
    );
    assertEquals(err.code, 'aborted');
  });
});

Deno.test('a good answer that breaks off is asked again only when the caller says so', () =>
  withEnv({ GEMINI_API_KEY: 'g1' }, async () => {
    const broken = () =>
      new Response(
        new ReadableStream({ pull: (controller) => controller.error(new TypeError('reset')) })
      );
    const submit = (brokenAnswerIsLost?: boolean) =>
      geminiRequest('models/veo:predictLongRunning', {}, { timeoutMs: 1_000, brokenAnswerIsLost });
    let calls = stubFetch(broken);
    assertEquals([await submit(), calls.length], [{}, 1]);
    calls = stubFetch(broken);
    await assertRejects(() => submit(true), AiProviderError);
    assertEquals(calls.length, 2);
  })
);

Deno.test('transport - an odd error body is a failure of the provider, not a crash', async () => {
  for (const body of [null, { error: { message: { text: 'busy' } } }, { error: 'busy' }]) {
    await withEnv({}, async () => {
      globalThis.fetch = (() =>
        Promise.resolve(Response.json(body, { status: 500 }))) as typeof fetch;
      const err = await assertRejects(
        () => chatCompletion('groq', ['gq'], {}, { timeoutMs: 1_000, attemptsPerKey: 1 }),
        AiProviderError
      );
      assertEquals([err.code, err.message], ['provider_error', 'groq API returned 500']);
    });
  }
});

Deno.test(
  'transport - a 429 that names a policy block in any field is not sent again',
  async () => {
    const error = { code: 429, message: 'Too many requests.' };
    const limit = { reason: 'RATE_LIMIT_EXCEEDED' };
    const blocked = { reason: 'CONTENT_BLOCKED' };
    for (const body of [
      { error: { code: 'CONTENT_BLOCKED' } },
      { error: { ...error, status: 'CONTENT_BLOCKED' } },
      { error: { ...error, details: [limit, blocked] } },
      { error: { ...error, details: [blocked] } },
    ]) {
      await withEnv({}, async () => {
        const calls = stubFetch(() => Response.json(body, { status: 429 }));
        const err = await assertRejects(
          () =>
            geminiRequest(
              'models/m:generateContent',
              {},
              { timeoutMs: 1_000, keys: ['g1', 'g2'], stopOn: mayBeRefusal }
            ),
          AiProviderError
        );
        assertEquals([body, isPolicyRejection(err), calls.length], [body, true, 1]);
      });
    }
  }
);
