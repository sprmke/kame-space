import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import {
  HOST_FACING_BUSY,
  HOST_FACING_GENERATION_FAILED,
  HOST_FACING_UNAVAILABLE,
} from '../hostFacingError.ts';
import { aiErrorResponse } from './aiErrorResponse.ts';
import { AiProviderError } from './llmTransport.ts';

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
