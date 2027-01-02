import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import {
  HOST_FACING_BUSY,
  HOST_FACING_GENERATION_FAILED,
  HOST_FACING_UNAVAILABLE,
} from '../hostFacingError.ts';
import { classifyToolFailure } from '../assistantToolFailureReason.ts';
import { aiErrorResponse, aiFailureMessage, toolErrorText } from './aiErrorResponse.ts';
import { AiOutputValidationError, AiProviderError } from './llmClient.ts';

const req = new Request('https://app.example/functions/v1/generate-marketing-caption', {
  method: 'POST',
});

Deno.test(
  'aiErrorResponse - provider credits used up reads as busy, never billing text',
  async () => {
    for (const err of [
      new AiProviderError(
        'anthropic',
        'quota_exhausted',
        'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.',
        400
      ),
      new AiProviderError(
        'openai',
        'quota_exhausted',
        'You exceeded your current quota, please check your plan and billing details.',
        429
      ),
    ]) {
      const res = await aiErrorResponse(req, err, 'test');
      assertEquals(res.status, 503);
      assertEquals((await res.json()).error, HOST_FACING_BUSY);
    }
  }
);

Deno.test("aiErrorResponse - a host never reads the provider's own words", async () => {
  const read = async (err: AiProviderError) => {
    const res = await aiErrorResponse(req, err, 'test');
    return [res.status, (await res.json()).error];
  };
  const failed = [503, HOST_FACING_GENERATION_FAILED];
  assertEquals(
    await read(new AiProviderError('anthropic', 'bad_request', 'messages: text is empty', 400)),
    failed
  );
  assertEquals(
    await read(new AiProviderError('gemini', 'auth', 'Your project was denied access', 403)),
    failed
  );
  assertEquals(
    await read(new AiProviderError('gemini', 'provider_error', 'The model is overloaded', 503)),
    [503, HOST_FACING_BUSY]
  );
  for (const text of ['gemini API key is not configured', 'No AI provider is configured (KEY)']) {
    assertEquals(await read(new AiProviderError('gemini', 'not_configured', text)), [
      503,
      HOST_FACING_UNAVAILABLE,
    ]);
  }
});

Deno.test('aiFailureMessage - the kind of failure picks the message, never its text', () => {
  const read = (...args: ConstructorParameters<typeof AiProviderError>) =>
    aiFailureMessage(new AiProviderError(...args), 'Fallback.');
  assertEquals(
    read('gemini', 'auth', 'Blocked for generativelanguage.googleapis.com', 403),
    'Fallback.'
  );
  assertEquals(read('gemini', 'empty_response', 'gemini returned no text'), 'Fallback.');
  assertEquals(read('gemini', 'rate_limited', 'Slow down', 429), HOST_FACING_BUSY);
  assertEquals(read('gemini', 'timeout', 'gemini took 45000 ms'), HOST_FACING_BUSY);
  assertEquals(read('gemini', 'aborted', 'AI request cancelled'), 'Request cancelled');
  const unreadable = new AiOutputValidationError('tokens.x is required', ['tokens.x']);
  assertEquals(aiFailureMessage(unreadable, 'Fallback.'), 'Fallback.');
});

Deno.test('aiFailureMessage: a declined prompt asks for other words, not for a retry', () => {
  const err = new AiProviderError('anthropic', 'refused', 'refused');
  assertEquals(
    aiFailureMessage(err, 'Fallback.'),
    'That request was declined. Try asking another way.'
  );
});

Deno.test("toolErrorText - a tool never hands the provider's own text to the model", () => {
  const fallback = 'Failed to draft a caption';
  const text = (err: unknown) => toolErrorText(err, fallback);
  assertEquals(text(new AiProviderError('gemini', 'auth', 'project 42 denied', 403)), fallback);
  assertEquals(text(new AiOutputValidationError('bad output', ['tokens.x'])), fallback);
  assertEquals(text(new Error('propertyId is required')), 'propertyId is required');
  assertEquals(text('odd'), fallback);
});

Deno.test('toolErrorText - a timed out or lost call is still one the model retries once', () => {
  for (const code of ['timeout', 'network'] as const) {
    const text = toolErrorText(new AiProviderError('gemini', code, 'project 42'), 'Failed');
    assertEquals([code, classifyToolFailure(text)], [code, 'retryable']);
    assertEquals(text.includes('project 42'), false);
  }
});
