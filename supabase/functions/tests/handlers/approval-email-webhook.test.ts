import { assertEquals, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { getMountedEdgeHandler } from '../../_shared/serveEdge.ts';
import { webhookContract } from '../harness/webhookContract.ts';

webhookContract({
  name: 'approval-email-webhook',
  signatureHeader: 'svix-signature',
  secretEnvKey: 'RESEND_INBOUND_WEBHOOK_SECRET',
  payload: JSON.stringify({
    type: 'email.received',
    data: { email_id: 'test', to: ['docs@example.test'] },
  }),
});

// The shared service client keeps the first `fetch` it sees, so this stays in place for the whole
// file and passes everything to the contract's own stub until a test sets `respond`.
const contractFetch = globalThis.fetch;
let respond: ((request: Request) => Promise<Response>) | null = null;
globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) =>
  respond ? respond(new Request(input, init)) : contractFetch(input, init)) as typeof fetch;

const ALERT_ENV: Record<string, string> = {
  SENTRY_DSN: 'https://public@sentry.test/1',
  SENTRY_SAMPLE_RATE_WARNING: '1',
  RESEND_INBOUND_WEBHOOK_SECRET: 'test-webhook-secret',
  OPS_ALERTS_FORCE_SEND: 'true',
  TELEGRAM_OPS_BOT_TOKEN: 'test-token',
  TELEGRAM_OPS_CHAT_ID: 'test-chat',
  OPS_ALERT_EMAILS: 'ops@example.test',
  RESEND_API_KEY: 'test-key',
};

Deno.test(
  'approval-email-webhook rejected signature raises an ops alert and no Sentry event',
  async () => {
    await import('../../approval-email-webhook/index.ts');
    const { resetSentryDsnCacheForTests } = await import('../../_shared/sentry.ts');
    const saved = Object.keys(ALERT_ENV).map((key) => [key, Deno.env.get(key)] as const);
    for (const [key, value] of Object.entries(ALERT_ENV)) Deno.env.set(key, value);
    resetSentryDsnCacheForTests();

    const alertKeys: string[] = [];
    const telegram: string[] = [];
    const email: string[] = [];
    const sentry: string[] = [];
    respond = async (request) => {
      const url = new URL(request.url);
      const body = await request.text();
      if (url.hostname === 'sentry.test') sentry.push(body);
      if (url.hostname === 'api.telegram.org') telegram.push(body);
      if (url.hostname === 'api.resend.com') email.push(body);
      if (url.pathname.endsWith('/rpc/bump_rate_limit')) return Response.json(1);
      if (url.pathname.endsWith('/ops_alerts') && request.method === 'POST') {
        const row = JSON.parse(body);
        alertKeys.push(row.alert_key);
        return Response.json({ ...row, id: 'alert-1', occurrences: 1, notify_count: 0 });
      }
      return Response.json([]);
    };
    try {
      const response = await getMountedEdgeHandler('approval-email-webhook')!(
        new Request('http://127.0.0.1:54321/approval-email-webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'svix-signature': 'deadbeef' },
          body: '{}',
        })
      );
      assertEquals(response.status, 403);
      assertEquals(alertKeys, ['webhook:resend_inbound_signature']);
      assertEquals(telegram.length, 1);
      assertStringIncludes(telegram[0], 'Resend inbound signature rejected');
      // The email backup is what still arrives when Telegram is down or not set up.
      assertEquals(email.length, 1);
      assertStringIncludes(email[0], 'ops@example.test');
      assertEquals(sentry, []);
    } finally {
      respond = null;
      for (const [key, value] of saved) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
      resetSentryDsnCacheForTests();
    }
  }
);
