import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AiProviderError } from './llmTransport.ts';
import { assertNotRefused, isPolicyRejection } from './policyRefusal.ts';

const REFUSED: Array<[string, unknown]> = [
  ['gemini block reason', { promptFeedback: { blockReason: 'BLOCKLIST' } }],
  ['gemini policy finish', { candidates: [{ finishReason: 'SPII' }] }],
  ['claude refusal', { stop_reason: 'refusal', content: [] }],
  ['openai content filter', { choices: [{ finish_reason: 'content_filter' }] }],
  ['openai refusal text', { choices: [{ message: { refusal: 'I cannot help with that.' } }] }],
];

for (const [name, json] of REFUSED) {
  Deno.test(`assertNotRefused: ${name}`, () => {
    const err = assertThrows(() => assertNotRefused('gemini', json), AiProviderError);
    assertEquals(isPolicyRejection(err), true);
  });
}

Deno.test('assertNotRefused lets ordinary, empty and unreadable answers through', () => {
  for (const json of [
    null,
    {},
    { candidates: [{ finishReason: 'STOP' }] },
    { candidates: [{ finishReason: 'MAX_TOKENS' }] },
    { candidates: [{ finishReason: 'RECITATION' }] },
    { stop_reason: 'end_turn' },
    { choices: [{ finish_reason: 'stop', message: { refusal: null } }] },
  ]) {
    assertNotRefused('gemini', json);
  }
});

Deno.test('isPolicyRejection: an ordinary failure is not a refusal', () => {
  assertEquals(isPolicyRejection(new AiProviderError('gemini', 'timeout', 'timed out')), false);
  assertEquals(
    isPolicyRejection(new AiProviderError('gemini', 'bad_request', 'API key not valid.', 400)),
    false
  );
});
