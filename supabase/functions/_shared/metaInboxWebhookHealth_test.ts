import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  auditMetaAppSubscriptions,
  META_OUTAGE_RECOVERY_HOURS,
  reconcileMetaAppSubscriptions,
  type MetaAppSubscription,
} from './metaInboxWebhookHealth.ts';
import { META_WEBHOOK_SUBSCRIBED_FIELDS } from './metaInboxConfig.ts';

const CALLBACK = 'https://abc.supabase.co/functions/v1/meta-inbox-webhook';
const FIELDS = ['messages', 'standby', 'message_edits'];

function subs(overrides: Partial<MetaAppSubscription> = {}): MetaAppSubscription[] {
  return [
    { object: 'page', callbackUrl: CALLBACK, active: true, fields: FIELDS },
    { object: 'instagram', callbackUrl: CALLBACK, active: true, fields: FIELDS },
    ...(overrides.object
      ? [{ object: overrides.object, callbackUrl: CALLBACK, active: true, fields: FIELDS }]
      : []),
  ];
}

const opts = { expectedCallbackUrl: CALLBACK, requiredFields: () => FIELDS };

Deno.test('auditMetaAppSubscriptions: a correctly configured app has no problems', () => {
  assertEquals(auditMetaAppSubscriptions(subs(), opts), []);
});

Deno.test('auditMetaAppSubscriptions: a missing object is reported', () => {
  const problems = auditMetaAppSubscriptions([subs()[0]!], opts);
  assertEquals(problems.length, 1);
  assertEquals(problems[0]!.object, 'instagram');
  assertEquals(problems[0]!.reason, 'missing');
});

Deno.test('auditMetaAppSubscriptions: a switched-off subscription is reported', () => {
  const problems = auditMetaAppSubscriptions(
    subs().map((row) => ({ ...row, active: row.object === 'page' ? false : row.active })),
    opts
  );
  assertEquals(problems.length, 1);
  assertEquals(problems[0]!.reason, 'inactive');
  assertEquals(problems[0]!.object, 'page');
});

Deno.test('auditMetaAppSubscriptions: a callback pointed at a tunnel is reported', () => {
  const problems = auditMetaAppSubscriptions(
    subs().map((row) => ({
      ...row,
      callbackUrl: row.object === 'instagram' ? 'https://abc.ngrok-free.app/wh' : row.callbackUrl,
    })),
    opts
  );
  assertEquals(problems.length, 1);
  assertEquals(problems[0]!.reason, 'wrong_callback_url');
  assertEquals(problems[0]!.object, 'instagram');
});

Deno.test('auditMetaAppSubscriptions: a trailing slash is not a mismatch', () => {
  assertEquals(
    auditMetaAppSubscriptions(
      subs().map((row) => ({ ...row, callbackUrl: `${CALLBACK}/` })),
      opts
    ),
    []
  );
});

Deno.test('auditMetaAppSubscriptions: missing fields are listed once per object', () => {
  const problems = auditMetaAppSubscriptions(
    subs().map((row) => ({ ...row, fields: ['messages'] })),
    opts
  );
  assertEquals(problems.length, 2);
  assertEquals(
    problems.every((problem) => problem.reason === 'missing_fields'),
    true
  );
  assertEquals(problems[0]!.detail.includes('standby'), true);
});

Deno.test('META_OUTAGE_RECOVERY_HOURS: covers the hour Meta stops delivering', () => {
  // Meta unsubscribes the app after an hour of failed deliveries, so the window has to be
  // wider than that plus the 10-minute reconcile overlap.
  assertEquals(META_OUTAGE_RECOVERY_HOURS >= 24, true);
});

Deno.test('auditMetaAppSubscriptions: instagram drift asks for manual App Dashboard fix', () => {
  const problems = auditMetaAppSubscriptions([subs()[0]!], opts);
  assertEquals(problems.length, 1);
  assertEquals(problems[0]!.object, 'instagram');
  assertEquals(problems[0]!.detail.includes('Meta App Dashboard'), true);
});

Deno.test('reconcileMetaAppSubscriptions: Instagram drift is not auto-repaired', async () => {
  const result = await reconcileMetaAppSubscriptions([
    { object: 'instagram', reason: 'missing', detail: 'No app subscription for instagram.' },
    { object: 'instagram', reason: 'missing_fields', detail: 'missing fields' },
  ]);
  assertEquals(result, { repaired: [], failed: [] });
});

Deno.test(
  'reconcileMetaAppSubscriptions: page drift re-subscribes the app with page fields',
  async () => {
    const env = ['META_APP_ID', 'META_APP_SECRET', 'META_WEBHOOK_VERIFY_TOKEN', 'PUBLIC_API_URL'];
    const previous = env.map((key) => [key, Deno.env.get(key)] as const);
    Deno.env.set('META_APP_ID', 'seed-app-id');
    Deno.env.set('META_APP_SECRET', 'seed-app-secret');
    Deno.env.set('META_WEBHOOK_VERIFY_TOKEN', 'seed-verify-token');
    Deno.env.set('PUBLIC_API_URL', 'https://abc.supabase.co');
    const requests: { url: URL; method: string }[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
      requests.push({ url: new URL(String(input)), method: init?.method ?? 'GET' });
      return Promise.resolve(
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
      );
    };
    try {
      const result = await reconcileMetaAppSubscriptions([
        { object: 'page', reason: 'missing_fields', detail: 'missing standby' },
        { object: 'page', reason: 'wrong_callback_url', detail: 'tunnel' },
      ]);
      assertEquals(result, { repaired: ['page'], failed: [] });
      assertEquals(requests.length, 1);
      const [request] = requests;
      assertEquals(request!.method, 'POST');
      assertEquals(request!.url.pathname.endsWith('/seed-app-id/subscriptions'), true);
      assertEquals(request!.url.searchParams.get('object'), 'page');
      assertEquals(request!.url.searchParams.get('callback_url'), CALLBACK);
      assertEquals(request!.url.searchParams.get('fields'), META_WEBHOOK_SUBSCRIBED_FIELDS);
    } finally {
      globalThis.fetch = realFetch;
      for (const [key, value] of previous) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  }
);

Deno.test(
  'reconcileMetaAppSubscriptions: a network failure never reports the request URL',
  async () => {
    const env = ['META_APP_ID', 'META_APP_SECRET', 'META_WEBHOOK_VERIFY_TOKEN', 'PUBLIC_API_URL'];
    const previous = env.map((key) => [key, Deno.env.get(key)] as const);
    Deno.env.set('META_APP_ID', 'seed-app-id');
    Deno.env.set('META_APP_SECRET', 'seed-app-secret');
    Deno.env.set('META_WEBHOOK_VERIFY_TOKEN', 'seed-verify-token');
    Deno.env.set('PUBLIC_API_URL', 'https://abc.supabase.co');
    const realFetch = globalThis.fetch;
    // Deno puts the whole URL in a failed fetch's message.
    globalThis.fetch = (input: string | URL | Request) =>
      Promise.reject(new TypeError(`error sending request for url (${String(input)})`));
    try {
      const result = await reconcileMetaAppSubscriptions([
        { object: 'page', reason: 'missing_fields', detail: 'missing standby' },
      ]);
      assertEquals(result.failed, [
        { object: 'page', error: 'Meta app subscriptions request failed' },
      ]);
    } finally {
      globalThis.fetch = realFetch;
      for (const [key, value] of previous) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  }
);
