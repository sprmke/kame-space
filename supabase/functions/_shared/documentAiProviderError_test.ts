/**
 * A provider's own error sentence never reaches a host from the receipt check or the ID check.
 * `fetch` is stubbed and billing has no org, so nothing touches the network or the database.
 */
import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { resetBreakersForTests } from './ai/chainRunner.ts';
import { resetKeyRotationForTests } from './ai/llmTransport.ts';
import { extractIdentityDocument } from './identityAiService.ts';
import { validateReceiptFile } from './receiptValidationService.ts';

const PROVIDER_SENTENCE = 'This request is not supported.';
const ENV: Record<string, string | undefined> = {
  GEMINI_API_KEYS: undefined,
  GEMINI_API_KEY: 'test-key',
  GROQ_API_KEY: undefined,
  ANTHROPIC_API_KEY: undefined,
  OPENAI_API_KEY: undefined,
  OPENCODE_GO_API_KEY: undefined,
};

function setEnv(key: string, value: string | undefined): void {
  if (value === undefined) Deno.env.delete(key);
  else Deno.env.set(key, value);
}

async function withRejectingProvider<T>(fn: () => Promise<T>): Promise<T> {
  const saved = Object.keys(ENV).map((key) => [key, Deno.env.get(key)] as const);
  const realFetch = globalThis.fetch;
  for (const [key, value] of Object.entries(ENV)) setEnv(key, value);
  globalThis.fetch = (() =>
    Promise.resolve(
      Response.json({ error: { code: 400, message: PROVIDER_SENTENCE } }, { status: 400 })
    )) as typeof fetch;
  resetKeyRotationForTests();
  resetBreakersForTests();
  try {
    return await fn();
  } finally {
    globalThis.fetch = realFetch;
    for (const [key, value] of saved) setEnv(key, value);
  }
}

Deno.test('receipt check keeps the provider error text from the host', async () => {
  const result = await withRejectingProvider(() =>
    validateReceiptFile(new File(['receipt'], 'receipt.png', { type: 'image/png' }))
  );
  assertEquals(result.aiModelError, 'AI validation is unavailable right now. Try again.');
});

Deno.test('ID check keeps the provider error text from its result', async () => {
  const result = await withRejectingProvider(() =>
    extractIdentityDocument({
      documentBytes: new Uint8Array([1, 2, 3]),
      documentMimeType: 'image/png',
    })
  );
  assertEquals(result.error, 'AI extraction is unavailable right now. Try again.');
});
