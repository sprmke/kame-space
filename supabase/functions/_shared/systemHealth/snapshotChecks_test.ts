import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import type { BreakerTripCode } from '../ai/breakerReport.ts';
import {
  DB_SIZE_REFERENCE_BYTES,
  evaluateAiProviders,
  evaluateDatabase,
  evaluateEmailTraffic,
  evaluatePayments,
  evaluateTenantIntegrations,
  type SystemHealthSnapshot,
} from './snapshotChecks.ts';

function snapshot(overrides: Partial<SystemHealthSnapshot> = {}): SystemHealthSnapshot {
  return {
    extensions: { pg_cron: true, pg_net: true },
    cron_jobs: [],
    vault_secret_names: ['project_url', 'anon_key'],
    db_size_bytes: 100 * 1024 ** 2,
    heartbeats: [],
    probes: [],
    platform_settings: null,
    ai_settings: null,
    meta: null,
    calendar_feeds: null,
    push: null,
    marketing_jobs: null,
    paymongo_last_event_at: null,
    ...overrides,
  };
}

const status = (checks: { id: string; status: string }[], id: string) =>
  checks.find((check) => check.id === id)?.status;

Deno.test('vault parity flags an edge secret without its Vault twin', () => {
  const get = (key: string) => (key === 'CALENDAR_SYNC_CRON_SECRET' ? 'x' : undefined);
  // Local without pg_cron: Vault is unused, so parity is off even when the edge secret is set.
  const checksLocalNoCron = evaluateDatabase(
    snapshot({ extensions: { pg_cron: false, pg_net: false } }),
    get,
    false
  );
  assertEquals(status(checksLocalNoCron, 'db.vault.parity.CALENDAR_SYNC_CRON_SECRET'), 'off');
  assertEquals(status(checksLocalNoCron, 'db.vault.parity.SD_REFUND_CRON_SECRET'), 'off');
  // Local with pg_cron: missing Vault twin warns.
  const checksLocalCron = evaluateDatabase(snapshot(), get, false);
  assertEquals(status(checksLocalCron, 'db.vault.parity.CALENDAR_SYNC_CRON_SECRET'), 'warn');
  assertEquals(status(checksLocalCron, 'db.vault.parity.SD_REFUND_CRON_SECRET'), 'off');
  const checksProd = evaluateDatabase(snapshot(), get, true);
  assertEquals(status(checksProd, 'db.vault.parity.CALENDAR_SYNC_CRON_SECRET'), 'error');
});

Deno.test('vault parity is ok when both sides are set', () => {
  const get = (key: string) => (key === 'CALENDAR_SYNC_CRON_SECRET' ? 'x' : undefined);
  const checks = evaluateDatabase(
    snapshot({ vault_secret_names: ['project_url', 'anon_key', 'calendar_sync_cron_secret'] }),
    get,
    true
  );
  assertEquals(status(checks, 'db.vault.parity.CALENDAR_SYNC_CRON_SECRET'), 'ok');
});

Deno.test('database size thresholds', () => {
  const at = (pct: number) =>
    status(
      evaluateDatabase(
        snapshot({ db_size_bytes: DB_SIZE_REFERENCE_BYTES * pct }),
        () => undefined,
        true
      ),
      'db.size'
    );
  assertEquals(at(0.5), 'ok');
  assertEquals(at(0.85), 'warn');
  assertEquals(at(0.96), 'error');
});

Deno.test('tenant integrations roll up counters', () => {
  const checks = evaluateTenantIntegrations(
    snapshot({
      meta: {
        total: 3,
        connected: 2,
        error: 0,
        disconnected: 1,
        token_expired: 1,
        token_expiring_7d: 0,
        webhook_unverified_24h: 0,
      },
      calendar_feeds: { active: 4, failing: 0, stale_6h: 1 },
      push: { active: 0, disabled: 0, failing: 0 },
    })
  );
  assertEquals(status(checks, 'tenant.meta.tokens'), 'error');
  assertEquals(status(checks, 'tenant.calendar.feeds'), 'warn');
  assertEquals(status(checks, 'tenant.push.subscriptions'), 'off');
});

const ai = (calls: number, errors = 0, rate_limited = 0, auth = 0) => ({
  calls,
  errors,
  rate_limited,
  auth,
  last_error_at: null,
});

Deno.test('AI provider traffic flags rejected keys and quota errors', () => {
  const checks = evaluateAiProviders(
    snapshot({ ai_providers: { gemini: ai(100, 5, 0, 2), groq: ai(50, 3, 3) } }),
    []
  );
  assertEquals(status(checks, 'traffic.ai.gemini'), 'error');
  assertEquals(status(checks, 'traffic.ai.groq'), 'warn');
  assertEquals(
    status(
      evaluateAiProviders(snapshot({ ai_providers: { gemini: ai(100, 20) } }), []),
      'traffic.ai.gemini'
    ),
    'warn'
  );
  assertEquals(
    status(
      evaluateAiProviders(snapshot({ ai_providers: { gemini: ai(100, 5) } }), []),
      'traffic.ai.gemini'
    ),
    'ok'
  );
  assertEquals(
    status(evaluateAiProviders(snapshot({ ai_providers: {} }), []), 'traffic.ai.groq'),
    'off'
  );
  assertEquals(evaluateAiProviders(snapshot(), []).length, 0);
});

Deno.test('AI provider rows show Claude and OpenAI calls with the breaker state', () => {
  const trip = <C extends BreakerTripCode>(code: C) => ({
    at: '2026-12-27T01:00:00.000Z',
    code,
    downUntil: '2026-12-27T02:00:00.000Z',
  });
  const checks = evaluateAiProviders(
    snapshot({ ai_providers: { anthropic: ai(12, 0), openai: ai(3, 0), gemini: ai(100, 5) } }),
    [
      {
        provider: 'anthropic',
        vendor: 'anthropic',
        breaker: 'open',
        lastTrip: trip('quota_exhausted'),
      },
      { provider: 'openai', vendor: 'openai', breaker: 'closed', lastTrip: trip('timeout') },
      { provider: 'gemini_free', vendor: 'gemini', breaker: 'open', lastTrip: trip('auth') },
    ]
  );
  const row = (vendor: string) => checks.find((c) => c.id === `traffic.ai.${vendor}`);
  const shown = (vendor: string) => [row(vendor)?.label, row(vendor)?.status, row(vendor)?.detail];
  assertEquals(shown('anthropic'), [
    'Claude calls (24h)',
    'warn',
    '12 calls, 0 failed, breaker open until 10:00 AM (credits or quota used up)',
  ]);
  assertEquals(shown('openai'), [
    'OpenAI calls (24h)',
    'ok',
    '3 calls, 0 failed, breaker closed, last opened 9:00 AM (timeouts)',
  ]);
  assertEquals(shown('gemini'), [
    'Gemini calls (24h)',
    'error',
    '100 calls, 5 failed, Free keys: breaker open until 10:00 AM (key rejected)',
  ]);
  assertEquals(shown('opencode_go'), ['OpenCode Go calls (24h)', 'off', 'Not configured']);
});

Deno.test('AI provider rows: a configured provider whose calls are unreadable is unknown', () => {
  const [claude] = evaluateAiProviders(snapshot({ ai_providers: {} }), [
    { provider: 'anthropic', vendor: 'anthropic', breaker: 'closed', lastTrip: null },
  ]);
  assertEquals(
    [claude.status, claude.detail],
    ['unknown', 'Calls could not be read, breaker closed']
  );
});

Deno.test('AI provider rows show spend this cycle and warn at the budget cap', () => {
  const claude = (spentUsd: number, capUsd: number | null) => {
    const spend = { cycleStart: '2026-12-01', spentUsd, capUsd };
    const [row] = evaluateAiProviders(
      snapshot({ ai_providers: { anthropic: { ...ai(12, 0), spend } } }),
      [{ provider: 'anthropic', vendor: 'anthropic', breaker: 'closed', lastTrip: null }]
    );
    return [row.status, row.detail, row.hint];
  };
  assertEquals(claude(12.4, 190), [
    'ok',
    '12 calls, 0 failed, $12.40 of $190.00 spent since Dec 1, breaker closed',
    undefined,
  ]);
  assertEquals(claude(190, 190), [
    'warn',
    '12 calls, 0 failed, $190.00 of $190.00 spent since Dec 1, breaker closed',
    'Budget cap reached. Skipped until the next credit cycle.',
  ]);
  assertEquals(claude(5, null), [
    'ok',
    '12 calls, 0 failed, $5.00 spent since Dec 1, breaker closed',
    undefined,
  ]);
});

Deno.test('email traffic: complaints warn, inbound only when configured', () => {
  const email = {
    bounced_7d: 1,
    complained_7d: 1,
    inbound_7d: 4,
    inbound_failed_7d: 1,
    inbound_last_at: null,
  };
  const off = evaluateEmailTraffic(snapshot({ email }), () => undefined);
  assertEquals(status(off, 'traffic.email.deliverability'), 'warn');
  assertEquals(status(off, 'traffic.email.inbound'), undefined);
  const on = evaluateEmailTraffic(snapshot({ email }), (key) =>
    key === 'RESEND_INBOUND_WEBHOOK_SECRET' ? 's' : undefined
  );
  assertEquals(status(on, 'traffic.email.inbound'), 'warn');
});

Deno.test('payments webhook check needs PayMongo configured', () => {
  assertEquals(evaluatePayments(snapshot(), () => undefined).length, 0);
  const get = (key: string) => (key === 'PAYMONGO_SECRET_KEY' ? 'sk' : undefined);
  assertEquals(status(evaluatePayments(snapshot(), get), 'traffic.paymongo.webhook'), 'off');
  assertEquals(
    status(
      evaluatePayments(snapshot({ paymongo_last_event_at: '2026-10-18T00:00:00Z' }), get),
      'traffic.paymongo.webhook'
    ),
    'ok'
  );
});

Deno.test('telegram bots without credentials warn and list the units', () => {
  const checks = evaluateTenantIntegrations(
    snapshot({
      telegram: {
        enabled: 3,
        missing_creds: 1,
        missing_items: [
          { channel: 'Property', unit_name: 'Unit 5', org_name: 'Acme', org_slug: 'acme' },
        ],
      },
    })
  );
  const check = checks.find((c) => c.id === 'tenant.telegram.credentials')!;
  assertEquals(check.status, 'warn');
  assertEquals(check.items?.[0], {
    label: 'Acme · Unit 5',
    detail: 'Property',
    href: '/admin/orgs/acme',
  });
});

Deno.test('meta webhook failures warn with affected pages', () => {
  const checks = evaluateTenantIntegrations(
    snapshot({
      meta: {
        total: 1,
        connected: 1,
        error: 0,
        disconnected: 0,
        token_expired: 0,
        token_expiring_7d: 0,
        webhook_unverified_24h: 0,
        webhook_failing: 1,
      },
      meta_items: [
        {
          display_name: 'Acme FB',
          platform: 'facebook',
          org_name: 'Acme',
          org_slug: 'acme',
          reason: 'Webhook failing',
        },
      ],
    })
  );
  const hooks = checks.find((c) => c.id === 'tenant.meta.webhooks')!;
  assertEquals(hooks.status, 'warn');
  assertEquals(hooks.items?.length, 1);
  assertEquals(status(checks, 'tenant.meta.tokens'), 'ok');
});

Deno.test('voice canary with no report is off in production, unknown elsewhere', () => {
  const ai_settings = {
    enabled: true,
    enforce_quotas: true,
    voice_health_status: 'unknown' as const,
    voice_health_checked_at: null,
    voice_health_failure_code: null,
  };
  assertEquals(
    status(evaluateTenantIntegrations(snapshot({ ai_settings }), true), 'tenant.voice.canary'),
    'off'
  );
  assertEquals(
    status(evaluateTenantIntegrations(snapshot({ ai_settings }), false), 'tenant.voice.canary'),
    'unknown'
  );
});
