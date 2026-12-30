import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { extractGeminiUsage } from './aiGeminiKeys.ts';

const usage = (usageMetadata: Record<string, number>) => extractGeminiUsage({ usageMetadata });

Deno.test('extractGeminiUsage - thinking tokens count as output next to the answer', () => {
  assertEquals(
    usage({
      promptTokenCount: 100,
      candidatesTokenCount: 200,
      thoughtsTokenCount: 3000,
      totalTokenCount: 3300,
    }),
    { inputTokens: 100, outputTokens: 3200 }
  );
});

Deno.test('extractGeminiUsage - thinking tokens are counted once when there is no answer', () => {
  assertEquals(usage({ promptTokenCount: 100, thoughtsTokenCount: 3000, totalTokenCount: 3100 }), {
    inputTokens: 100,
    outputTokens: 3000,
  });
});

Deno.test('extractGeminiUsage - without thinking the count stays the same', () => {
  assertEquals(usage({ promptTokenCount: 100, candidatesTokenCount: 200, totalTokenCount: 300 }), {
    inputTokens: 100,
    outputTokens: 200,
  });
  assertEquals(usage({ promptTokenCount: 100, totalTokenCount: 300 }), {
    inputTokens: 100,
    outputTokens: 200,
  });
});
