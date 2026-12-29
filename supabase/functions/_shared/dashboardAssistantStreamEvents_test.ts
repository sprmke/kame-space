import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { AiProviderError } from './ai/llmTransport.ts';
import { isAssistantTurnAbortedError } from './dashboardAssistantStreamEvents.ts';

Deno.test('a model call the host stopped counts as a stopped turn, a failed one does not', () => {
  const failure = (code: 'aborted' | 'timeout') => new AiProviderError('gemini', code, code);
  assertEquals(isAssistantTurnAbortedError(failure('aborted')), true);
  assertEquals(isAssistantTurnAbortedError(failure('timeout')), false);
});
