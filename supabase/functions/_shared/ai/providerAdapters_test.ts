import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { buildGeminiBody } from './providerAdapters.ts';

const request = {
  system: 's',
  parts: [{ text: 'hi' }],
  temperature: 0,
  maxOutputTokens: 16,
};

Deno.test('gemini-3.5-flash-lite gets thinkingLevel minimal for a zero budget (#744)', () => {
  const body = buildGeminiBody({ ...request, thinkingBudget: 0 }, 'gemini-3.5-flash-lite');
  assertEquals(body.generationConfig.thinkingConfig, { thinkingLevel: 'minimal' });
});

Deno.test('other models keep thinkingBudget 0, including a 2.5 override', () => {
  for (const model of ['gemini-3.1-flash-lite', 'gemini-2.5-flash-lite']) {
    const body = buildGeminiBody({ ...request, thinkingBudget: 0 }, model);
    assertEquals(body.generationConfig.thinkingConfig, { thinkingBudget: 0 });
  }
});

Deno.test('gemini-3.5-flash-lite gets thinkingLevel medium for a non-zero budget (#744)', () => {
  const body = buildGeminiBody({ ...request, thinkingBudget: 2048 }, 'gemini-3.5-flash-lite');
  assertEquals(body.generationConfig.thinkingConfig, { thinkingLevel: 'medium' });
});

Deno.test('other models keep a non-zero thinking budget', () => {
  const body = buildGeminiBody({ ...request, thinkingBudget: 2048 }, 'gemini-3.1-flash-lite');
  assertEquals(body.generationConfig.thinkingConfig, { thinkingBudget: 2048 });
});
