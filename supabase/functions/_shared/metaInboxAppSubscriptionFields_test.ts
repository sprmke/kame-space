import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  auditMetaAppSubscriptions,
  fetchMetaAppSubscriptions,
  requiredMetaAppFields,
} from './metaInboxWebhookHealth.ts';

// Incident kame-space#688. Seed values only; fetch is stubbed, no network.
const CALLBACK = 'https://seed.supabase.co/functions/v1/meta-inbox-webhook';

const PAGE_FIELDS = [
  'messages',
  'message_echoes',
  'messaging_postbacks',
  'message_reads',
  'message_reactions',
  'message_edits',
  'standby',
  'messaging_handovers',
  'messaging_referrals',
];

// Instagram's own messaging webhook fields (singular handover/referral, messaging_seen).
const INSTAGRAM_FIELDS = [
  'messages',
  'message_echoes',
  'messaging_postbacks',
  'messaging_seen',
  'message_reactions',
  'standby',
  'messaging_handover',
  'messaging_referral',
];

async function auditGraphResponse(data: unknown[]) {
  Deno.env.set('META_APP_ID', 'seed-app-id');
  Deno.env.set('META_APP_SECRET', 'seed-app-secret');
  const realFetch = globalThis.fetch;
  globalThis.fetch = () =>
    Promise.resolve(
      new Response(JSON.stringify({ data }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    );
  try {
    const subscriptions = await fetchMetaAppSubscriptions();
    return auditMetaAppSubscriptions(subscriptions, {
      expectedCallbackUrl: CALLBACK,
      requiredFields: requiredMetaAppFields,
    });
  } finally {
    globalThis.fetch = realFetch;
    Deno.env.delete('META_APP_ID');
    Deno.env.delete('META_APP_SECRET');
  }
}

// Graph GET /app/subscriptions returns each field as { name, version }, not a bare string
// (Meta Webhooks "Subscriptions Edge" guide example; restfb models it as SubscriptionField).
Deno.test('incident 688: a fully subscribed page app subscription in Graph shape passes the audit', async () => {
  const problems = await auditGraphResponse([
    {
      object: 'page',
      callback_url: CALLBACK,
      active: true,
      fields: PAGE_FIELDS.map((name) => ({ name, version: 'v21.0' })),
    },
    {
      object: 'instagram',
      callback_url: CALLBACK,
      active: true,
      fields: INSTAGRAM_FIELDS.map((name) => ({ name, version: 'v21.0' })),
    },
  ]);
  const pageProblems = problems.filter((problem) => problem.object === 'page');
  console.log('audit message:', problems.map((problem) => problem.detail).join(' ') || '(none)');
  assertEquals(pageProblems, []);
});

// Instagram uses different field names, so the Page list can never be satisfied for it.
Deno.test('incident 688: an instagram app subscription with every Instagram messaging field passes the audit', async () => {
  const problems = await auditGraphResponse([
    { object: 'page', callback_url: CALLBACK, active: true, fields: PAGE_FIELDS },
    { object: 'instagram', callback_url: CALLBACK, active: true, fields: INSTAGRAM_FIELDS },
  ]);
  const instagramProblems = problems.filter((problem) => problem.object === 'instagram');
  console.log(
    'instagram problems:',
    instagramProblems.map((problem) => problem.detail).join(' ') || '(none)'
  );
  assertEquals(instagramProblems, []);
});
