import { assert, assertEquals, assertFalse } from 'https://deno.land/std@0.224.0/assert/mod.ts';

// Incident kame-space#884.

const SENTRY_ENVELOPE_HOST = 'o0.ingest.sentry.io';
const APP_SECRET = 'meta_test_app_secret_32_chars!!';

Deno.env.set('EDGE_HANDLER_TEST', '1');
Deno.env.set('SUPABASE_URL', 'http://127.0.0.1:54321');
Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test-service-role-key');
Deno.env.set('SUPABASE_ANON_KEY', 'test-anon-key');
Deno.env.set('META_APP_ID', 'test_app_id');
Deno.env.set('META_APP_SECRET', APP_SECRET);

const CLOUDFLARE_522_HTML =
  '<!DOCTYPE html>\n<!--[if lt IE 7]> <html class="no-js ie6 oldie" lang="en-US"> <![endif]-->\n' +
  '<html lang="en-US"><head><title>supabase.co | 522: Connection timed out</title></head>' +
  '<body><h1>Connection timed out</h1><p>Error code 522</p></body></html>';

const sentryBodies: string[] = [];
const loggedErrors: unknown[][] = [];

function mockedFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.includes(SENTRY_ENVELOPE_HOST)) {
    sentryBodies.push(String(init?.body ?? ''));
    return Promise.resolve(new Response('{}', { status: 200 }));
  }
  if (url.includes('/rest/v1/rpc/meta_webhook_enqueue')) {
    return Promise.resolve(
      new Response(CLOUDFLARE_522_HTML, {
        status: 522,
        headers: { 'Content-Type': 'text/html; charset=UTF-8' },
      })
    );
  }
  return Promise.resolve(new Response('{}', { status: 599 }));
}

await import('../../meta-inbox-webhook/index.ts');
const { getMountedEdgeHandler } = await import('../../_shared/serveEdge.ts');
const { resetSentryDsnCacheForTests } = await import('../../_shared/sentry.ts');

async function sign(rawBody: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    'raw',
    enc.encode(APP_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(rawBody)));
  return `sha256=${Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('')}`;
}

const SEEDED_PAYLOAD = JSON.stringify({
  object: 'instagram',
  entry: [
    {
      id: 'seed-entry-1',
      time: 1766483860000,
      messaging: [
        {
          sender: { id: 'seed-sender' },
          recipient: { id: 'seed-entry-1' },
          timestamp: 1766483860000,
          message: { mid: 'seed-mid-1', text: 'seed hello' },
        },
      ],
    },
  ],
});

Deno.test(
  'meta-inbox-webhook: a gateway HTML error page is condensed before logging and Sentry',
  async () => {
    const handler = getMountedEdgeHandler('meta-inbox-webhook');
    assert(handler, 'meta-inbox-webhook handler not mounted');

    // Deno runs every test file in one process: keep the DSN, fetch and console overrides
    // inside this test so later files never see a Sentry capture.
    const originalFetch = globalThis.fetch;
    const originalConsoleError = console.error;
    Deno.env.set('SENTRY_DSN', `https://publickey@${SENTRY_ENVELOPE_HOST}/1`);
    resetSentryDsnCacheForTests();
    globalThis.fetch = mockedFetch as typeof fetch;
    console.error = (...args: unknown[]) => {
      loggedErrors.push(args);
    };
    let res: Response;
    try {
      res = await handler(
        new Request('http://127.0.0.1:54321/functions/v1/meta-inbox-webhook', {
          method: 'POST',
          headers: { 'X-Hub-Signature-256': await sign(SEEDED_PAYLOAD) },
          body: SEEDED_PAYLOAD,
        })
      );
    } finally {
      globalThis.fetch = originalFetch;
      console.error = originalConsoleError;
      Deno.env.delete('SENTRY_DSN');
      resetSentryDsnCacheForTests();
    }
    assertEquals(res.status, 500);

    const logged = loggedErrors.find((a) => String(a[0]).includes('enqueue failed'));
    assert(logged, 'enqueue failure was not logged');
    const loggedText = logged.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
    assert(sentryBodies.length >= 1, 'no Sentry envelope captured');
    const sentryEvent = sentryBodies[0].split('\n')[2];

    assertFalse(
      /<!doctype html|<html/i.test(loggedText),
      `log carries raw HTML: ${loggedText.slice(0, 60)}`
    );
    assertFalse(/<!doctype html|<html/i.test(sentryEvent), 'Sentry event carries raw HTML');
    assert(sentryEvent.includes('522'), 'Sentry event lost the 522 status');
  }
);
