import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { buildGeminiBody } from './providerAdapters.ts';

const request = {
  system: 's',
  parts: [{ text: 'hi' }],
  temperature: 0,
  maxOutputTokens: 16,
};

Deno.test('a zero thinking budget is sent as thinkingLevel minimal (#744)', () => {
  const body = buildGeminiBody({ ...request, thinkingBudget: 0 });
  assertEquals(body.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
});

Deno.test('a non-zero thinking budget is passed through', () => {
  const body = buildGeminiBody({ ...request, thinkingBudget: 2048 });
  assertEquals(body.generationConfig.thinkingConfig, { thinkingBudget: 2048 });
});
