/**
 * Ops alert dispatcher (ledger PR-027) against the local Postgres.
 *
 * Runs with `OPS_ALERTS_FORCE_SEND=true`; channel delivery is stubbed so the DB state machine
 * is exercised without sending anything. Failed-delivery cases flip the stub off. The
 * Telegram/email adapters are covered by the operator fire drill.
 *
 * Run with a local stack up:
 *   bun run test:edge:ops-alerts
 */

import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';

import { LOCAL_SUPABASE_SERVICE_ROLE_KEY, LOCAL_SUPABASE_URL } from './_localSupabaseEnv.ts';

Deno.env.set('OPS_ALERTS_FORCE_SEND', 'true');
Deno.env.set('TELEGRAM_OPS_BOT_TOKEN', 'test-ops-token');
Deno.env.set('TELEGRAM_OPS_CHAT_ID', '100');
Deno.env.delete('RESEND_API_KEY');

const realFetch = globalThis.fetch.bind(globalThis);
let deliverySucceeds = true;
globalThis.fetch = (input, init) => {
  const url =
    typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
  if (url.includes('api.telegram.org') || url.includes('api.resend.com')) {
    const status = deliverySucceeds ? 200 : 500;
    return Promise.resolve(
      new Response(JSON.stringify({ ok: deliverySucceeds }), {
        status,
        headers: { 'content-type': 'application/json' },
      })
    );
  }
  return realFetch(input, init);
};

const { raiseOpsAlert, resolveOpsAlert } = await import('../_shared/ops/opsAlert.ts');

const supabase = createClient(LOCAL_SUPABASE_URL, LOCAL_SUPABASE_SERVICE_ROLE_KEY);
const KEY = `test:ops-alert:${Date.now()}-${Math.floor(Math.random() * 1e6)}`;

async function cleanup() {
  await supabase.from('ops_alerts').delete().eq('alert_key', KEY);
}

Deno.test(
  'ops alert: first raise notifies and the second aggregates without re-notifying',
  async () => {
    await cleanup();
    try {
      const first = await raiseOpsAlert({
        key: KEY,
        tier: 'p0',
        source: 'probe',
        title: 'Synthetic probe failing',
        summary: 'GET /health 503',
      });
      assertEquals(first.notified, true);

      const second = await raiseOpsAlert({
        key: KEY,
        tier: 'p0',
        source: 'probe',
        title: 'Synthetic probe failing',
        summary: 'GET /health 503',
      });
      assertEquals(second.notified, false);

      const { data } = await supabase
        .from('ops_alerts')
        .select('occurrences, notify_count, status')
        .eq('alert_key', KEY)
        .single();
      assertEquals(data?.occurrences, 2);
      assertEquals(data?.notify_count, 1);
      assertEquals(data?.status, 'open');
    } finally {
      await cleanup();
    }
  }
);

Deno.test('ops alert: re-notifies once the tier interval has passed', async () => {
  await cleanup();
  try {
    await raiseOpsAlert({ key: KEY, tier: 'p1', source: 'job', title: 'Cron stale' });
    const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    await supabase
      .from('ops_alerts')
      .update({ last_notified_at: twoHoursAgo })
      .eq('alert_key', KEY);

    const again = await raiseOpsAlert({ key: KEY, tier: 'p1', source: 'job', title: 'Cron stale' });
    assertEquals(again.notified, true);
  } finally {
    await cleanup();
  }
});

Deno.test('ops alert: failed delivery leaves the alert retryable', async () => {
  await cleanup();
  deliverySucceeds = false;
  try {
    const failed = await raiseOpsAlert({
      key: KEY,
      tier: 'p1',
      source: 'job',
      title: 'Cron stale',
    });
    assertEquals(failed.notified, false);

    const { data: afterFailure } = await supabase
      .from('ops_alerts')
      .select('last_notified_at, notify_count, notify_claim_id, notify_claim_expires_at')
      .eq('alert_key', KEY)
      .single();
    assertEquals(afterFailure?.last_notified_at, null);
    assertEquals(afterFailure?.notify_count, 0);
    assertEquals(afterFailure?.notify_claim_id, null);
    assertEquals(afterFailure?.notify_claim_expires_at, null);

    deliverySucceeds = true;
    const retried = await raiseOpsAlert({
      key: KEY,
      tier: 'p1',
      source: 'job',
      title: 'Cron stale',
    });
    assertEquals(retried.notified, true);

    const { data: afterRetry } = await supabase
      .from('ops_alerts')
      .select('last_notified_at, notify_count')
      .eq('alert_key', KEY)
      .single();
    assertEquals(afterRetry?.notify_count, 1);
    assertEquals(typeof afterRetry?.last_notified_at, 'string');
  } finally {
    deliverySucceeds = true;
    await cleanup();
  }
});

Deno.test('ops alert: an abandoned claim is taken over after expiry', async () => {
  await cleanup();
  try {
    const expired = new Date(Date.now() - 60 * 1000).toISOString();
    const { error } = await supabase.from('ops_alerts').insert({
      alert_key: KEY,
      tier: 'p2',
      source: 'vendor',
      title: 'Vendor status',
      status: 'open',
      notify_claim_id: 'crashed-worker',
      notify_claim_expires_at: expired,
    });
    assertEquals(error, null);

    const raised = await raiseOpsAlert({
      key: KEY,
      tier: 'p2',
      source: 'vendor',
      title: 'Vendor status',
    });
    assertEquals(raised.notified, true);

    const { data } = await supabase
      .from('ops_alerts')
      .select('last_notified_at, notify_count, notify_claim_id, notify_claim_expires_at')
      .eq('alert_key', KEY)
      .single();
    assertEquals(data?.notify_count, 1);
    assertEquals(data?.notify_claim_id, null);
    assertEquals(data?.notify_claim_expires_at, null);
    assertEquals(typeof data?.last_notified_at, 'string');
  } finally {
    await cleanup();
  }
});

Deno.test('ops alert: an active claim blocks a concurrent sender', async () => {
  await cleanup();
  try {
    const active = new Date(Date.now() + 60 * 1000).toISOString();
    const { error } = await supabase.from('ops_alerts').insert({
      alert_key: KEY,
      tier: 'p2',
      source: 'vendor',
      title: 'Vendor status',
      status: 'open',
      notify_claim_id: 'in-flight-worker',
      notify_claim_expires_at: active,
    });
    assertEquals(error, null);

    const raised = await raiseOpsAlert({
      key: KEY,
      tier: 'p2',
      source: 'vendor',
      title: 'Vendor status',
    });
    assertEquals(raised.notified, false);

    const { data } = await supabase
      .from('ops_alerts')
      .select('last_notified_at, notify_count, notify_claim_id')
      .eq('alert_key', KEY)
      .single();
    assertEquals(data?.last_notified_at, null);
    assertEquals(data?.notify_count, 0);
    assertEquals(data?.notify_claim_id, 'in-flight-worker');
  } finally {
    await cleanup();
  }
});

Deno.test('ops alert: resolve closes the row and a later raise opens a new one', async () => {
  await cleanup();
  try {
    await raiseOpsAlert({ key: KEY, tier: 'p2', source: 'vendor', title: 'Vendor status' });
    await resolveOpsAlert(KEY, 'Recovered');

    const { data: resolved } = await supabase
      .from('ops_alerts')
      .select('status')
      .eq('alert_key', KEY)
      .single();
    assertEquals(resolved?.status, 'resolved');

    const raised = await raiseOpsAlert({
      key: KEY,
      tier: 'p2',
      source: 'vendor',
      title: 'Vendor status',
    });
    assertEquals(raised.notified, true);

    const { count } = await supabase
      .from('ops_alerts')
      .select('id', { count: 'exact', head: true })
      .eq('alert_key', KEY);
    assertEquals(count, 2);
  } finally {
    await cleanup();
  }
});
