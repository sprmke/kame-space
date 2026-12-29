import { assertEquals, assertThrows } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { AiProviderError } from './llmTransport.ts';
import { assertNotRefused, isPolicyRejection } from './policyRefusal.ts';

const REFUSED: Array<[string, unknown]> = [
  ['gemini block reason', { promptFeedback: { blockReason: 'BLOCKLIST' } }],
  ['gemini policy finish', { candidates: [{ finishReason: 'SPII' }] }],
  [
    'gemini blocked rating',
    { candidates: [{ finishReason: 'OTHER', safetyRatings: [{}, { blocked: true }] }] },
  ],
  [
    'gemini blocked rating on text that matched a source',
    { candidates: [{ finishReason: 'RECITATION', safetyRatings: [{ blocked: true }] }] },
  ],
  [
    'gemini policy message with a general finish',
    { candidates: [{ finishReason: 'OTHER', finishMessage: 'Blocked by the content policy.' }] },
  ],
  ['gemini blocked prompt', { promptFeedback: { safetyRatings: [{ blocked: true }] } }],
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
    { candidates: [{ finishReason: 'STOP', safetyRatings: [{ blocked: false }] }] },
    { candidates: [{ finishReason: 'MAX_TOKENS' }] },
    { stop_reason: 'end_turn' },
    { choices: [{ finish_reason: 'stop', message: { refusal: null } }] },
  ]) {
    assertNotRefused('gemini', json);
  }
});

Deno.test('text that matched a source is not used, and is not a refusal of the prompt', () => {
  const err = assertThrows(
    () => assertNotRefused('gemini', { candidates: [{ finishReason: 'RECITATION' }] }),
    AiProviderError
  );
  assertEquals([err.code, isPolicyRejection(err)], ['empty_response', false]);
});

Deno.test('isPolicyRejection: an ordinary failure is not a refusal', () => {
  assertEquals(isPolicyRejection(new AiProviderError('gemini', 'timeout', 'timed out')), false);
  assertEquals(
    isPolicyRejection(new AiProviderError('gemini', 'bad_request', 'API key not valid.', 400)),
    false
  );
});
