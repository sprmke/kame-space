import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  auditMetaAppSubscriptions,
  META_OUTAGE_RECOVERY_HOURS,
  reconcileMetaAppSubscriptions,
  requiredMetaAppFields,
  type MetaAppSubscription,
} from './metaInboxWebhookHealth.ts';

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

const opts = { expectedCallbackUrl: CALLBACK, requiredFields: FIELDS };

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
  assertEquals(problems.every((problem) => problem.reason === 'missing_fields'), true);
  assertEquals(problems[0]!.detail.includes('standby'), true);
});

Deno.test('META_OUTAGE_RECOVERY_HOURS: covers the hour Meta stops delivering', () => {
  // Meta unsubscribes the app after an hour of failed deliveries, so the window has to be
  // wider than that plus the 10-minute reconcile overlap.
  assertEquals(META_OUTAGE_RECOVERY_HOURS >= 24, true);
});

Deno.test('auditMetaAppSubscriptions: missing fields list every required field once', () => {
  const problems = auditMetaAppSubscriptions(
    [
      { object: 'page', callbackUrl: CALLBACK, active: true, fields: ['messages'] },
      { object: 'instagram', callbackUrl: CALLBACK, active: true, fields: ['messages'] },
    ],
    {
      expectedCallbackUrl: CALLBACK,
      requiredFields: ['messages', 'message_echoes', 'standby'],
    }
  );
  assertEquals(problems.length, 2);
  assertEquals(problems[0]!.detail.includes('message_echoes'), true);
  assertEquals(problems[0]!.detail.includes('standby'), true);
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
  assertEquals(result.attempted, 0);
  assertEquals(result.repaired, []);
  assertEquals(result.failed, []);
});

Deno.test('requiredMetaAppFields: instagram uses instagram field names, page keeps page names', () => {
  const page = requiredMetaAppFields('page');
  const instagram = requiredMetaAppFields('instagram');
  assertEquals(page.includes('message_reads'), true);
  assertEquals(instagram.includes('message_reads'), false);
  assertEquals(instagram.includes('messaging_seen'), true);
  assertEquals(instagram.includes('messaging_referral'), true);
  assertEquals(instagram.includes('messaging_handover'), true);
  assertEquals(instagram.includes('messaging_handovers'), false);
});
