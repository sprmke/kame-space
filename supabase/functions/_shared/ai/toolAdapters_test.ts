import { assertEquals, assertThrows } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { toolParametersToJsonSchema } from './jsonSchema.ts';
import type { GeminiContent } from './llmTools.ts';
import { AiProviderError } from './llmTransport.ts';
import {
  buildAnthropicToolBody,
  buildChatToolBody,
  parseAnthropicToolResponse,
  parseChatToolResponse,
  type ToolTurnRequest,
} from './toolAdapters.ts';

const tools = [
  {
    name: 'get_booking',
    description: 'Look up a booking.',
    parameters: {
      type: 'OBJECT',
      properties: { bookingId: { type: 'STRING' }, filters: { type: 'OBJECT' } },
      required: ['bookingId'],
    },
  },
  { name: 'get_rates', description: 'Rates.', parameters: { type: 'OBJECT', properties: {} } },
];

/** Two calls in one round, answered in the opposite order, plus a photo the host attached. */
const history: GeminiContent[] = [
  {
    role: 'user',
    parts: [
      { text: 'Check booking B1 and the rates' },
      { inlineData: { mimeType: 'image/png', data: 'aGk=' } },
    ],
  },
  {
    role: 'model',
    parts: [
      { text: '' },
      { functionCall: { name: 'get_booking', args: { bookingId: 'B1' } }, thoughtSignature: 's' },
      { functionCall: { name: 'get_rates', args: {} } },
    ],
  },
  {
    role: 'user',
    parts: [
      { functionResponse: { name: 'get_rates', response: { nightly: 3500 } } },
      { functionResponse: { name: 'get_booking', response: { status: 'PENDING_REVIEW' } } },
    ],
  },
];

const turn = (overrides: Partial<ToolTurnRequest> = {}): ToolTurnRequest => ({
  system: 'You help hosts.',
  history,
  tools,
  toolMode: 'auto',
  temperature: 0,
  maxOutputTokens: 512,
  ...overrides,
});

Deno.test('Claude body pairs each tool_result with its tool_use by name, results first', () => {
  const body = buildAnthropicToolBody('claude-haiku-5-5', turn());
  assertEquals(body.messages, [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Check booking B1 and the rates' },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGk=' } },
      ],
    },
    {
      role: 'assistant',
      content: [
        { type: 'tool_use', id: 'call_1_1', name: 'get_booking', input: { bookingId: 'B1' } },
        { type: 'tool_use', id: 'call_1_2', name: 'get_rates', input: {} },
      ],
    },
    {
      role: 'user',
      content: [
        { type: 'tool_result', tool_use_id: 'call_1_2', content: '{"nightly":3500}' },
        { type: 'tool_result', tool_use_id: 'call_1_1', content: '{"status":"PENDING_REVIEW"}' },
      ],
    },
  ]);
  assertEquals(body.system, 'You help hosts.');
  assertEquals(body.tool_choice, { type: 'auto' });
  assertEquals(body.thinking, { type: 'disabled' });
});

Deno.test('a call the loop did not run still gets a result, so the next round is valid', () => {
  const body = buildAnthropicToolBody(
    'claude-haiku-5-5',
    turn({ history: [history[0], history[1], { role: 'user', parts: [history[2].parts[1]] }] })
  );
  assertEquals(body.messages[2].content, [
    { type: 'tool_result', tool_use_id: 'call_1_1', content: '{"status":"PENDING_REVIEW"}' },
    {
      type: 'tool_result',
      tool_use_id: 'call_1_2',
      content: '{"error":"This tool call was not run."}',
    },
  ]);
});

Deno.test("Gemini's own thoughts are not sent to Claude or OpenAI", () => {
  const thinking: GeminiContent[] = [
    { role: 'user', parts: [{ text: 'Hi' }] },
    { role: 'model', parts: [{ text: 'Private thought', thought: true }, { text: 'Hello.' }] },
    { role: 'user', parts: [{ text: 'Rates?' }] },
  ];
  const req = turn({ history: thinking });
  for (const body of [
    buildAnthropicToolBody('claude-sonnet-5-5', req),
    buildChatToolBody('openai', 'gpt-5.4-mini', req),
  ]) {
    const sent = JSON.stringify(body);
    assertEquals([sent.includes('Private thought'), sent.includes('Hello.')], [false, true]);
  }
});

Deno.test('Claude thinking is off: Sonnet 5.5 between_tools, Haiku disabled', () => {
  const sonnet = buildAnthropicToolBody('claude-sonnet-5-5', turn());
  assertEquals(sonnet.thinking, { type: 'between_tools' });
  const haiku = buildAnthropicToolBody('claude-haiku-5-5', turn({ toolMode: 'any' }));
  assertEquals(haiku.tool_choice, { type: 'any' });
  assertEquals(haiku.thinking, { type: 'disabled' });
});

Deno.test('tool parameters convert to JSON Schema with open objects', () => {
  assertEquals(toolParametersToJsonSchema(tools[0].parameters), {
    type: 'object',
    properties: { bookingId: { type: 'string' }, filters: { type: 'object' } },
    required: ['bookingId'],
  });
});

Deno.test('chat body: assistant tool_calls, then one tool message per call', () => {
  const body = buildChatToolBody('openai', 'gpt-5.4-mini', turn({ toolMode: 'any' }));
  assertEquals(body.messages.slice(1), [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Check booking B1 and the rates' },
        { type: 'image_url', image_url: { url: 'data:image/png;base64,aGk=' } },
      ],
    },
    {
      role: 'assistant',
      content: null,
      tool_calls: [
        {
          id: 'call_1_1',
          type: 'function',
          function: { name: 'get_booking', arguments: '{"bookingId":"B1"}' },
        },
        { id: 'call_1_2', type: 'function', function: { name: 'get_rates', arguments: '{}' } },
      ],
    },
    { role: 'tool', tool_call_id: 'call_1_2', content: '{"nightly":3500}' },
    { role: 'tool', tool_call_id: 'call_1_1', content: '{"status":"PENDING_REVIEW"}' },
  ]);
  assertEquals(body.messages[0], { role: 'system', content: 'You help hosts.' });
  assertEquals(body.tool_choice, 'required');
  assertEquals(body.max_completion_tokens, 512);
  assertEquals(body.reasoning_effort, 'none');

  const groq = buildChatToolBody('groq', 'llama', turn());
  assertEquals(groq.max_tokens, 512);
  assertEquals(groq.temperature, 0);
  assertEquals(groq.tool_choice, 'auto');
});

Deno.test('Claude tool_use blocks come back as Gemini-shaped calls; thinking is ignored', () => {
  const result = parseAnthropicToolResponse({
    content: [
      { type: 'thinking', thinking: 'Checking the booking.', signature: 'x' },
      { type: 'text', text: 'Let me check.' },
      { type: 'tool_use', id: 'toolu_01', name: 'get_booking', input: { bookingId: 'B1' } },
    ],
    stop_reason: 'tool_use',
    usage: { input_tokens: 820, output_tokens: 41 },
  });
  assertEquals(result.toolCalls, [{ name: 'get_booking', arguments: { bookingId: 'B1' } }]);
  assertEquals(result.text, 'Let me check.');
  assertEquals(result.modelParts, [
    { text: 'Let me check.' },
    {
      functionCall: { name: 'get_booking', args: { bookingId: 'B1' } },
      // The exact string matters: Gemini refuses any other made-up signature.
      thoughtSignature: 'context_engineering_is_the_way_to_go',
    },
  ]);
  assertEquals([result.inputTokens, result.outputTokens], [820, 41]);
});

const chatCalls = (...calls: Array<[name: string, args: string]>) => ({
  choices: [
    {
      message: {
        content: null,
        tool_calls: calls.map(([name, args]) => ({
          id: `call_${name}`,
          type: 'function',
          function: { name, arguments: args },
        })),
      },
    },
  ],
  usage: { prompt_tokens: 900, completion_tokens: 30 },
});

Deno.test('OpenAI tool_calls parse their JSON arguments', () => {
  const result = parseChatToolResponse(
    'openai',
    chatCalls(['get_booking', '{"bookingId":"B1"}'], ['get_rates', '{}'])
  );
  assertEquals(result.toolCalls, [
    { name: 'get_booking', arguments: { bookingId: 'B1' } },
    { name: 'get_rates', arguments: {} },
  ]);
  assertEquals(result.text, null);
  // Only the first call of a round is signed, as Gemini does itself.
  assertEquals(result.modelParts, [
    {
      functionCall: { name: 'get_booking', args: { bookingId: 'B1' } },
      thoughtSignature: 'context_engineering_is_the_way_to_go',
    },
    { functionCall: { name: 'get_rates', args: {} } },
  ]);
});

Deno.test('text cut off before the end is not an answer', () => {
  const content = [{ type: 'text', text: 'Your balance is' }];
  for (const stop_reason of ['max_tokens', 'model_context_window_exceeded']) {
    const err = assertThrows(
      () => parseAnthropicToolResponse({ content, stop_reason }),
      AiProviderError
    );
    assertEquals(err.code, 'empty_response');
  }
  const message = { content: 'Your balance is' };
  const err = assertThrows(
    () => parseChatToolResponse('openai', { choices: [{ finish_reason: 'length', message }] }),
    AiProviderError
  );
  assertEquals(err.code, 'empty_response');
  const done = parseChatToolResponse('openai', { choices: [{ finish_reason: 'stop', message }] });
  assertEquals(done.text, 'Your balance is');
});

Deno.test('a cut-off or malformed tool call never runs and keeps its token usage', () => {
  const claude = {
    content: [
      { type: 'text', text: 'Let me check.' },
      { type: 'tool_use', id: 'toolu_1', name: 'get_booking', input: {} },
    ],
    usage: { input_tokens: 800, output_tokens: 512 },
  };
  const cutOff = assertThrows(
    () => parseAnthropicToolResponse({ ...claude, stop_reason: 'max_tokens' }),
    AiProviderError
  );
  assertEquals(cutOff.code, 'empty_response');
  assertEquals(cutOff.usage, { inputTokens: 800, outputTokens: 512 });
  assertThrows(
    () => parseAnthropicToolResponse({ ...claude, stop_reason: 'model_context_window_exceeded' }),
    AiProviderError
  );
  for (const broken of [
    { name: undefined },
    { name: 42 },
    { id: '' },
    { id: 42 },
    { input: undefined },
    { input: 'B1' },
  ]) {
    const content = [{ ...claude.content[1], ...broken }];
    assertThrows(
      () => parseAnthropicToolResponse({ ...claude, content, stop_reason: 'tool_use' }),
      AiProviderError
    );
  }
  assertEquals(
    parseAnthropicToolResponse({ ...claude, stop_reason: 'tool_use' }).toolCalls.length,
    1
  );

  for (const args of ['{"booking', '', '  ', '[]', 'null', '"B1"']) {
    const malformed = assertThrows(
      () => parseChatToolResponse('openai', chatCalls(['get_rates', '{}'], ['get_booking', args])),
      AiProviderError
    );
    assertEquals(malformed.code, 'empty_response');
    assertEquals(malformed.usage, { inputTokens: 900, outputTokens: 30 });
  }
  assertThrows(() => parseChatToolResponse('openai', chatCalls(['', '{}'])), AiProviderError);
});

Deno.test('a turn with neither text nor a call is an empty response (the chain may retry)', () => {
  const err = assertThrows(
    () => parseAnthropicToolResponse({ content: [], stop_reason: 'end_turn' }),
    AiProviderError
  );
  assertEquals(err.code, 'empty_response');
  assertThrows(
    () => parseChatToolResponse('openai', { choices: [{ message: { content: '' } }] }),
    AiProviderError
  );
});

Deno.test('a refusal counts as one also when the rest of the answer cannot be read', () => {
  const claude = { content: 7, stop_reason: 'refusal' };
  const openai = { choices: [{ message: { refusal: 'No.', content: 7, tool_calls: 7 } }] };
  for (const parse of [
    () => parseAnthropicToolResponse(claude),
    () => parseChatToolResponse('openai', openai),
  ]) {
    assertEquals(assertThrows(parse, AiProviderError).code, 'refused');
  }
});

Deno.test('a refusal ends the call: nothing of it is used, its usage is kept', () => {
  const content = [
    { type: 'text', text: 'Sure, the' },
    { type: 'tool_use', name: 'get_rates', input: {} },
  ];
  const usage = { input_tokens: 800, output_tokens: 12 };
  const claude = assertThrows(
    () => parseAnthropicToolResponse({ content, stop_reason: 'refusal', usage }),
    AiProviderError
  );
  assertEquals([claude.code, claude.usage], ['refused', { inputTokens: 800, outputTokens: 12 }]);
  for (const choice of [
    { finish_reason: 'content_filter', message: { content: 'Sure, the' } },
    { finish_reason: 'stop', message: { content: null, refusal: 'No.' } },
  ]) {
    const openai = assertThrows(
      () => parseChatToolResponse('openai', { choices: [choice] }),
      AiProviderError
    );
    assertEquals(openai.code, 'refused');
  }
});

Deno.test('a tool result whose call is no longer in history is sent as plain text', () => {
  const body = buildAnthropicToolBody('claude-haiku-5-5', turn({ history: [history[2]] }));
  assertEquals(body.messages, [
    {
      role: 'user',
      content: [
        { type: 'text', text: 'Result of get_rates: {"nightly":3500}' },
        { type: 'text', text: 'Result of get_booking: {"status":"PENDING_REVIEW"}' },
      ],
    },
  ]);
});
