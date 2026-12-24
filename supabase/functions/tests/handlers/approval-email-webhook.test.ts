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
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls.push(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    return Promise.resolve(new Response('{}', { status: 200 }));
  }) as typeof fetch;
  const previousDsn = Deno.env.get('SENTRY_DSN');
  const previousSecret = Deno.env.get('RESEND_INBOUND_WEBHOOK_SECRET');
  Deno.env.set('SENTRY_DSN', 'http://public@127.0.0.1:54321/1');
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
      calls.some((url) => url.includes('/api/1/envelope')),
      false,
      'rejected signature must not post to Sentry'
    );
  } finally {
    globalThis.fetch = originalFetch;
    if (previousDsn === undefined) Deno.env.delete('SENTRY_DSN');
    else Deno.env.set('SENTRY_DSN', previousDsn);
    if (previousSecret === undefined) Deno.env.delete('RESEND_INBOUND_WEBHOOK_SECRET');
    else Deno.env.set('RESEND_INBOUND_WEBHOOK_SECRET', previousSecret);
    resetSentryDsnCacheForTests();
  }
});
