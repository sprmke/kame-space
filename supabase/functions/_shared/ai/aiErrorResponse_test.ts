import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { HOST_FACING_BUSY, HOST_FACING_GENERIC } from '../hostFacingError.ts';
import { aiErrorResponse, providerFailureMessage, toolErrorText } from './aiErrorResponse.ts';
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

Deno.test('providerFailureMessage - the provider text never reaches a host', () => {
  for (const err of [
    new AiProviderError('anthropic', 'auth', 'invalid x-api-key', 401),
    new AiProviderError('anthropic', 'bad_request', 'messages: text must be non-empty', 400),
  ]) {
    assertEquals(providerFailureMessage(err, HOST_FACING_GENERIC), HOST_FACING_GENERIC);
  }
});

Deno.test('providerFailureMessage: a declined prompt asks for other words, not for a retry', () => {
  const err = new AiProviderError('anthropic', 'refused', 'refused');
  assertEquals(
    providerFailureMessage(err, 'Something went wrong. Try again.'),
    'That request was declined. Try asking another way.'
  );
});

Deno.test("toolErrorText - a tool never hands the provider's own text to the model", () => {
  const fallback = 'Failed to draft a caption';
  const text = (err: unknown) => toolErrorText(err, fallback);
  assertEquals(text(new AiProviderError('gemini', 'auth', 'project 42 denied', 403)), fallback);
  assertEquals(text(new AiProviderError('gemini', 'timeout', 'project 42')), HOST_FACING_BUSY);
  assertEquals(text(new AiOutputValidationError('bad output', ['tokens.x'])), fallback);
  assertEquals(text(new Error('propertyId is required')), 'propertyId is required');
  assertEquals(text('odd'), fallback);
});
