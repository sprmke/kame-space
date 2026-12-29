import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { getMountedEdgeHandler } from '../../_shared/serveEdge.ts';
import { webhookContract } from '../harness/webhookContract.ts';

webhookContract({
  name: 'approval-email-webhook',
  signatureHeader: 'svix-signature',
  secretEnvKey: 'RESEND_INBOUND_WEBHOOK_SECRET',
  payload: JSON.stringify({ type: 'email.received', data: { email_id: 'test', to: ['docs@example.test'] } }),
});

Deno.test('approval-email-webhook rejected signature raises no Sentry event', async () => {
  const originalFetch = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    const body = input instanceof Request ? await input.clone().text() : init?.body;
    calls.push(`${url} ${typeof body === 'string' ? body : new TextDecoder().decode(body as Uint8Array)}`);
    return new Response('{}', { status: 200 });
  }) as typeof fetch;
  const previousDsn = Deno.env.get('SENTRY_DSN');
  const previousSecret = Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');
  const previousRate = Deno.env.get('SENTRY_SAMPLE_RATE_WARNING');
  Deno.env.set('SENTRY_DSN', 'http://public@127.0.0.1:54321/1');
  Deno.env.set('SENTRY_SAMPLE_RATE_WARNING', '1');
  Deno.env.set('RESEND_INBOUND_WEBHOOK_SECRET', 'test-webhook-secret');
  const { resetSentryDsnCacheForTests } = await import('../../_shared/sentry.ts');
  resetSentryDsnCacheForTests();
  try {
    const handler = getMountedEdgeHandler('approval-email-webhook');
    assertEquals(handler !== null, true);
    const response = await handler!(
      new Request('http://127.0.0.1:54321/approval-email-webhook', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'svix-signature': 'deadbeef' },
        body: '{}',
      })
    );
    assertEquals(response.status, 403);
    assertEquals(
      calls.some((call) => call.includes('resend inbound signature rejected')),
      false,
      'rejected signature must not post to Sentry'
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousRate === undefined) Deno.env.delete('SENTRY_SAMPLE_RATE_WARNING');
    else Deno.env.set('SENTRY_SAMPLE_RATE_WARNING', previousRate);
    if (previousDsn === undefined) Deno.env.delete('SENTRY_DSN');
    else Deno.env.set('SENTRY_DSN', previousDsn);
    if (previousSecret === undefined) Deno.env.delete('RESEND_INBOUND_WEBHOOK_SECRET');
    else Deno.env.set('RESEND_INBOUND_WEBHOOK_SECRET', previousSecret);
    resetSentryDsnCacheForTests();
  }
});
