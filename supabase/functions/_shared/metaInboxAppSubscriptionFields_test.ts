import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  auditMetaAppSubscriptions,
  fetchMetaAppSubscriptions,
  requiredMetaAppFields,
} from './metaInboxWebhookHealth.ts';

// Incident kame-space#688.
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

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) Deno.env.delete(key);
  else Deno.env.set(key, value);
}

function graphFields(names: string[]) {
  return names.map((name) => ({ name, version: 'v21.0' }));
}

async function auditGraphResponse(data: unknown[]) {
  const previousAppId = Deno.env.get('META_APP_ID');
  const previousAppSecret = Deno.env.get('META_APP_SECRET');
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
    restoreEnv('META_APP_ID', previousAppId);
    restoreEnv('META_APP_SECRET', previousAppSecret);
  }
}

// Graph GET /app/subscriptions returns each field as { name, version }, not a bare string
// (Meta Webhooks "Subscriptions Edge" guide example; restfb models it as SubscriptionField).
Deno.test(
  'incident 688: a fully subscribed page app subscription in Graph shape passes the audit',
  async () => {
    const problems = await auditGraphResponse([
      {
        object: 'page',
        callback_url: CALLBACK,
        active: true,
        fields: graphFields(PAGE_FIELDS),
      },
      {
        object: 'instagram',
        callback_url: CALLBACK,
        active: true,
        fields: graphFields(INSTAGRAM_FIELDS),
      },
    ]);
    assertEquals(problems, []);
  }
);

Deno.test(
  'incident 688: an instagram app subscription with every Instagram messaging field passes the audit',
  async () => {
    const problems = await auditGraphResponse([
      { object: 'page', callback_url: CALLBACK, active: true, fields: PAGE_FIELDS },
      { object: 'instagram', callback_url: CALLBACK, active: true, fields: INSTAGRAM_FIELDS },
    ]);
    const instagramProblems = problems.filter((problem) => problem.object === 'instagram');
    assertEquals(instagramProblems, []);
  }
);

Deno.test(
  'incident 688: a Graph-shaped subscription still reports a field that is really missing',
  async () => {
    const problems = await auditGraphResponse([
      {
        object: 'page',
        callback_url: CALLBACK,
        active: true,
        fields: graphFields(PAGE_FIELDS.filter((name) => name !== 'standby')),
      },
      {
        object: 'instagram',
        callback_url: CALLBACK,
        active: true,
        fields: graphFields(INSTAGRAM_FIELDS.filter((name) => name !== 'messaging_seen')),
      },
    ]);
    assertEquals(problems, [
      {
        object: 'page',
        reason: 'missing_fields',
        detail: 'App subscription for page is missing standby.',
      },
      {
        object: 'instagram',
        reason: 'missing_fields',
        detail:
          'App subscription for instagram is missing messaging_seen. Fix manually in the Meta App Dashboard.',
      },
    ]);
  }
);
