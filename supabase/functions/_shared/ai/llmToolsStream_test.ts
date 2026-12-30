/** Streamed and stopped tool-loop rounds. `fetch` is stubbed and billing has no org. */
import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { generateWithTools, generateWithToolsStream } from './llmTools.ts';
import { resetKeyRotationForTests } from './llmTransport.ts';

const realFetch = globalThis.fetch;

const ENV_KEYS = [
  'GEMINI_API_KEY',
  'GEMINI_API_KEYS',
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
] as const;
type Env = Partial<Record<(typeof ENV_KEYS)[number], string>>;
type Reply = { stream: () => Response; whole?: () => Response };

/** Runs `fn` with only these variables set, then restores them and `fetch`. */
async function withEnv<T>(env: Env, fn: () => Promise<T>): Promise<T> {
  const saved = ENV_KEYS.map((name) => [name, Deno.env.get(name)] as const);
  const apply = (name: string, value?: string) =>
    value === undefined ? Deno.env.delete(name) : Deno.env.set(name, value);
  for (const name of ENV_KEYS) apply(name, env[name]);
  resetKeyRotationForTests();
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
    for (const [name, value] of saved) apply(name, value);
  }
}

/** Runs one streamed round against stubbed answers and records what the caller saw. */
function streamRound({ stream, whole }: Reply) {
  return withEnv({ GEMINI_API_KEY: 'k1' }, async () => {
    globalThis.fetch = ((url: string) =>
      Promise.resolve(url.includes('streamGenerateContent') ? stream() : whole!())) as typeof fetch;
    const seen: string[] = [];
    const req = {
      feature: 'dashboard_assistant' as const,
      prompt: { id: 'test_stream', version: '1' },
      system: 'You are helpful.',
      user: 'Hi',
      billing: { organizationId: null },
    };
    const result = await generateWithToolsStream({
      ...req,
      onTextDelta: (delta) => seen.push(delta),
      onTextRetract: () => seen.push('<retract>'),
    });
    const plain = whole ? await generateWithTools(req) : null;
    return { result, seen, plain };
  });
}

const sse = (events: unknown[], newline = '\n') =>
  new Response(events.map((e) => `data: ${JSON.stringify(e)}${newline}${newline}`).join(''));
const event = (parts: unknown[], finishReason?: string) => ({
  candidates: [{ content: { role: 'model', parts }, finishReason }],
});
const usageOnly = { usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 6 } };
const callA = { functionCall: { name: 'a', args: { x: 1 } }, thoughtSignature: 'sig-1' };
const callB = { functionCall: { name: 'b', args: {} } };

for (const [name, newline] of [
  ['LF', '\n'],
  ['CRLF', '\r\n'],
]) {
  Deno.test(
    `a streamed reply keeps every text piece before a usage-only event (${name})`,
    async () => {
      const { result, seen } = await streamRound({
        stream: () =>
          sse(
            [event([{ text: 'Two arrivals ' }]), event([{ text: 'today.' }], 'STOP'), usageOnly],
            newline
          ),
      });
      assertEquals(seen, ['Two arrivals ', 'today.']);
      assertEquals(result.text, 'Two arrivals today.');
    }
  );
}

Deno.test('a streamed round keeps tool calls and signatures from every event', async () => {
  const { result, seen } = await streamRound({
    stream: () => sse([event([{ text: 'Checking' }]), event([callA]), event([callB], 'STOP')]),
  });
  assertEquals(
    result.toolCalls.map((c) => c.name),
    ['a', 'b']
  );
  assertEquals(result.modelParts, [{ text: 'Checking' }, callA, callB]);
  assertEquals(seen, ['Checking', '<retract>']);
});

for (const reason of ['MAX_TOKENS', 'SAFETY']) {
  Deno.test(`a round stopped by ${reason} gives no answer and no tool call`, async () => {
    const parts = [{ text: 'Your balance is ' }, callA];
    const { result, seen, plain } = await streamRound({
      stream: () =>
        sse([event([parts[0]]), event([callA]), event([{ text: 'late' }], reason), usageOnly]),
      whole: () => Response.json(event(parts, reason)),
    });
    for (const round of [result, plain!]) {
      assertEquals([round.text, round.toolCalls, round.modelParts], [null, [], []]);
      assertEquals(round.stopReason, reason);
    }
    assertEquals(seen, ['Your balance is ', '<retract>']);
  });
}

Deno.test('a tool call from a stream that closes early never runs', async () => {
  const { result, seen } = await streamRound({
    stream: () => sse([event([callA])]),
    whole: () => Response.json(event([{ text: 'Your balance is paid.' }], 'STOP')),
  });
  assertEquals([result.text, result.toolCalls], ['Your balance is paid.', []]);
  assertEquals(seen, []);
});

Deno.test('a preview from a stream that closes early is taken back before the retry', async () => {
  const { result, seen } = await streamRound({
    stream: () => sse([event([{ text: 'Your balance ' }])]),
    whole: () => Response.json(event([{ text: 'Your balance is paid.' }], 'STOP')),
  });
  assertEquals(result.text, 'Your balance is paid.');
  assertEquals(seen, ['Your balance ', '<retract>']);
});

Deno.test('text in the event that says the reply was cut off is never shown', async () => {
  const { seen } = await streamRound({
    stream: () => sse([event([{ text: 'Your balance is ' }], 'MAX_TOKENS')]),
  });
  assertEquals(seen, []);
});

/** Output tokens recorded for one org-billed turn whose stream closes early, after a usage count. */
async function recordedForBrokenStream(cancel?: AbortController) {
  const recorded: unknown[] = [];
  const env = { SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'test' };
  await withEnv({ GEMINI_API_KEY: 'k1', ...env }, async () => {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const request = new Request(input, init);
      if (request.url.includes('/ai_platform_usage_events')) {
        recorded.push((await request.json()).output_tokens);
      }
      if (request.url.startsWith('https://db.test')) return Response.json([]);
      request.signal.throwIfAborted();
      if (!request.url.includes('streamGenerateContent')) {
        return Response.json({
          ...event([{ text: 'Paid.' }], 'STOP'),
          usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 2 },
        });
      }
      cancel?.abort();
      return sse([event([{ text: 'Your ' }]), usageOnly]);
    }) as typeof fetch;
    const turn = generateWithToolsStream({
      feature: 'dashboard_assistant',
      prompt: { id: 'test_stream', version: '1' },
      system: 'You are helpful.',
      user: 'Hi',
      billing: { organizationId: 'org-1', quotaChecked: true },
      signal: cancel?.signal,
      onTextDelta: () => {},
    });
    if (cancel) await assertRejects(() => turn);
    else await turn;
  });
  return recorded;
}

Deno.test(
  'a stream that closes early is billed for what it used, and so is the retry',
  async () => {
    assertEquals(await recordedForBrokenStream(), [6, 2]);
  }
);

Deno.test('a cancelled stream is still not billed', async () => {
  assertEquals(await recordedForBrokenStream(new AbortController()), []);
});
