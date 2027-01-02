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

// The verifier decodes the part after `whsec_` as Base64 and uses the bytes as the HMAC key.
const CURRENT_KEY = 'current-test-signing-key';
const OLD_KEY = 'old-test-signing-key';

const ALERT_ENV: Record<string, string> = {
  SENTRY_DSN: 'https://public@sentry.test/1',
  SENTRY_SAMPLE_RATE_WARNING: '1',
  RESEND_INBOUND_WEBHOOK_SECRET: `whsec_${btoa(CURRENT_KEY)}`,
  OPS_ALERTS_FORCE_SEND: 'true',
  TELEGRAM_OPS_BOT_TOKEN: 'test-token',
  TELEGRAM_OPS_CHAT_ID: 'test-chat',
  OPS_ALERT_EMAILS: 'ops@example.test',
  RESEND_API_KEY: 'test-key',
};

const encoder = new TextEncoder();

/** The headers of a complete Resend delivery of `{}`. */
async function deliverySignedWith(signingKey: string): Promise<Record<string, string>> {
  const id = 'msg_test';
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(signingKey),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(`${id}.${timestamp}.{}`));
  return {
    'svix-id': id,
    'svix-timestamp': timestamp,
    'svix-signature': `v1,${btoa(String.fromCharCode(...new Uint8Array(signature)))}`,
  };
}

Deno.test(
  'approval-email-webhook rejected signature raises an ops alert, with Sentry as the fallback',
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
    let alertWriteFails = false;
    respond = async (request) => {
      const url = new URL(request.url);
      const body = await request.text();
      if (url.hostname === 'sentry.test') sentry.push(body);
      if (url.hostname === 'api.telegram.org') telegram.push(body);
      if (url.hostname === 'api.resend.com') email.push(body);
      if (url.pathname.endsWith('/rpc/bump_rate_limit')) return Response.json(1);
      if (url.pathname.endsWith('/ops_alerts') && request.method === 'POST') {
        if (alertWriteFails) return Response.json({ message: 'unavailable' }, { status: 500 });
        const row = JSON.parse(body);
        alertKeys.push(row.alert_key);
        return Response.json({ ...row, id: 'alert-1', occurrences: 1, notify_count: 0 });
      }
      return Response.json([]);
    };
    const warnings: unknown[][] = [];
    const originalWarn = console.warn;
    console.warn = (...args: unknown[]) => warnings.push(args);
    const post = (headers: Record<string, string>) =>
      getMountedEdgeHandler('approval-email-webhook')!(
        new Request('http://127.0.0.1:54321/approval-email-webhook', {
          method: 'POST',
          headers: { 'content-type': 'application/json', ...headers },
          body: '{}',
        })
      );
    try {
      const accepted = await post(await deliverySignedWith(CURRENT_KEY));
      assertEquals(accepted.status, 200, 'the configured secret must be one the verifier accepts');
      assertEquals(alertKeys, []);

      const signed = await deliverySignedWith(OLD_KEY);
      const { 'svix-id': _id, ...withoutId } = signed;
      const { 'svix-timestamp': _timestamp, ...withoutTimestamp } = signed;
      const probes = [{}, withoutId, withoutTimestamp, { ...signed, 'svix-signature': 'deadbeef' }];
      for (const probe of probes) assertEquals((await post(probe)).status, 403);
      assertEquals(alertKeys, [], 'a request that is not a Resend delivery must not page anyone');
      assertEquals(
        warnings,
        probes.map(() => [
          '[approval-email-webhook] Rejected a request with incomplete signature headers',
        ])
      );

      warnings.length = 0;
      assertEquals((await post(signed)).status, 403);
      assertEquals(warnings, [
        ['[approval-email-webhook] Rejected a complete delivery: signature or timestamp not valid'],
      ]);
      assertEquals(alertKeys, ['webhook:resend_inbound_signature']);
      assertEquals(telegram.length, 1);
      assertStringIncludes(telegram[0], 'Resend inbound signature rejected');
      assertStringIncludes(telegram[0], 'look for 403 responses');
      assertStringIncludes(telegram[0], 'check for an expired timestamp before resending.');
      assertEquals(email.length, 1);
      assertStringIncludes(email[0], 'ops@example.test');
      assertEquals(sentry, []);

      alertWriteFails = true;
      assertEquals((await post(signed)).status, 403);
      assertEquals(sentry.length, 1, 'an alert that cannot be recorded must still reach Sentry');
      assertStringIncludes(sentry[0], 'resend inbound signature rejected');

      for (const key of [
        'OPS_ALERTS_FORCE_SEND',
        'TELEGRAM_OPS_BOT_TOKEN',
        'TELEGRAM_OPS_CHAT_ID',
        'OPS_ALERT_EMAILS',
      ]) {
        Deno.env.delete(key);
      }
      resetSentryDsnCacheForTests();
      assertEquals((await post(signed)).status, 403);
      assertEquals(sentry.length, 2, 'with ops alerts off, Sentry must still get the rejection');
      assertStringIncludes(sentry[1], 'resend inbound signature rejected');
      for (const probe of probes) assertEquals((await post(probe)).status, 403);
      assertEquals(sentry.length, 2, 'a probe must not reach Sentry');
      assertEquals([telegram.length, email.length], [1, 1]);
    } finally {
      respond = null;
      console.warn = originalWarn;
      for (const [key, value] of saved) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
      resetSentryDsnCacheForTests();
    }
  }
);
