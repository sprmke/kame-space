/** Streamed and stopped tool-loop rounds. `fetch` is stubbed and billing has no org. */
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { generateWithTools, generateWithToolsStream } from './llmTools.ts';
import { resetKeyRotationForTests } from './llmTransport.ts';

const realFetch = globalThis.fetch;

type Reply = { stream: () => Response; whole?: () => Response };

/** Runs one streamed round against stubbed answers and records what the caller saw. */
async function streamRound({ stream, whole }: Reply) {
  const saved = Deno.env.get('GEMINI_API_KEY');
  Deno.env.set('GEMINI_API_KEY', 'k1');
  Deno.env.delete('GEMINI_API_KEYS');
  resetKeyRotationForTests();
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
  try {
    const result = await generateWithToolsStream({
      ...req,
      onTextDelta: (delta) => seen.push(delta),
      onTextRetract: () => seen.push('<retract>'),
    });
    const plain = whole ? await generateWithTools(req) : null;
    return { result, seen, plain };
  } finally {
    globalThis.fetch = realFetch;
    if (saved === undefined) Deno.env.delete('GEMINI_API_KEY');
    else Deno.env.set('GEMINI_API_KEY', saved);
  }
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
      stream: () => sse([event([parts[0]]), event([callA]), event([], reason), usageOnly]),
      whole: () => Response.json(event(parts, reason)),
    });
    for (const round of [result, plain!]) {
      assertEquals([round.text, round.toolCalls, round.modelParts], [null, [], []]);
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
