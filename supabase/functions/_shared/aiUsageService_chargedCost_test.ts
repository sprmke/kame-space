/**
 * Charged cost (what the host pays) versus real cost (what the platform pays), from the recorded
 * call to the daily limits (#935).
 */
import { assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { loadMatrix } from './aiLimitAdmin.ts';
import { clearAiLimitCache } from './aiLimitResolver.ts';
import {
  AiQuotaExceededError,
  assertOrgAndPropertyAiQuota,
  getOrgAiPropertyUsageBreakdown,
  getOrgAiUsageBreakdown,
  getOrgAiUsageSummary,
  getPropertyAiUsageSummary,
  recordAiUsage,
} from './aiUsageService.ts';
import { resolveVoiceReceptionistSessionBudget } from './voiceReceptionistService.ts';

const ORG = 'org-1';
const PROPERTY = 'property-1';
const ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AI_PLATFORM_DAILY_COST_USD_CAP',
  'POSTHOG_API_KEY',
];

type Settings = Record<string, unknown>;

let settings: Settings = {};
let propertySettings: Settings | null = null;
let today = freshDay();
let propertyDay = { ...freshDay(), property_id: PROPERTY };
let events: Record<string, unknown>[] = [];

function freshDay() {
  return {
    organization_id: ORG,
    usage_date: new Date().toISOString().slice(0, 10),
    call_count: 0,
    estimated_cost_usd: 0,
    charged_cost_usd: 0,
    credits_consumed: 0,
  };
}

/** One function for the whole file: the shared service client keeps the first `fetch` it sees. */
function fakeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = String(input);
  if (url.includes('/rpc/increment_ai_platform_')) {
    const body = JSON.parse(String(init?.body));
    const day = url.includes('property_usage_daily') ? propertyDay : today;
    day.call_count += body.p_call_count;
    day.estimated_cost_usd += body.p_estimated_cost_usd;
    day.charged_cost_usd += body.p_charged_cost_usd;
    day.credits_consumed += body.p_credits_consumed;
    return Promise.resolve(Response.json(null));
  }
  if (url.includes('/ai_platform_usage_events') && init?.method === 'POST') {
    events.push(JSON.parse(String(init.body)));
    return Promise.resolve(Response.json([{ id: 'event-1' }]));
  }
  let rows: Record<string, unknown>[] = [];
  if (url.includes('/ai_platform_global_settings')) rows = [settings];
  if (url.includes('/ai_platform_usage_daily')) rows = [today];
  if (url.includes('/ai_platform_property_usage_daily')) rows = [propertyDay];
  if (url.includes('/ai_platform_usage_events')) rows = events;
  if (url.includes('/ai_platform_property_settings') && propertySettings) rows = [propertySettings];
  if (url.includes('/organizations')) rows = [{ id: ORG, name: 'Test org', slug: 'test-org' }];
  return Promise.resolve(Response.json(selectColumns(url, rows)));
}

/** Like PostgREST: a column the query does not name is not returned. */
function selectColumns(url: string, rows: Record<string, unknown>[]) {
  const select = new URL(url).searchParams.get('select');
  if (!select || select === '*') return rows;
  const columns = select.split(',');
  return rows.map((row) =>
    Object.fromEntries(columns.filter((c) => c in row).map((c) => [c, row[c]]))
  );
}

async function withUsageDb(overrides: Settings, fn: () => Promise<void>) {
  const realFetch = globalThis.fetch;
  const saved = ENV_KEYS.map((key) => [key, Deno.env.get(key)] as const);
  Deno.env.set('SUPABASE_URL', 'https://db.test');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test');
  Deno.env.set('AI_PLATFORM_DAILY_COST_USD_CAP', '0');
  Deno.env.delete('POSTHOG_API_KEY');
  clearAiLimitCache();
  settings = { id: 1, credit_unit_usd: 0.001, default_daily_cost_usd_limit: 10, ...overrides };
  today = freshDay();
  propertyDay = { ...freshDay(), property_id: PROPERTY };
  propertySettings = null;
  events = [];
  globalThis.fetch = fakeFetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
    clearAiLimitCache();
    for (const [key, value] of saved) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
}

/** One call answered by a dearer provider: the platform paid `realUsd`, the host `chargedUsd`. */
const record = (realUsd: number, chargedUsd: number) =>
  recordAiUsage({
    organizationId: ORG,
    propertyId: PROPERTY,
    feature: 'receipt_validation',
    provider: 'anthropic',
    model: 'test-model',
    estimatedCostUsd: realUsd,
    creditCostUsd: chargedUsd,
  });

const gate = () => assertOrgAndPropertyAiQuota(ORG, null, 'receipt_validation');

Deno.test('the daily limit counts the exact charged cost, not whole credits', async () => {
  await withUsageDb({}, async () => {
    await record(0.02, 0.0002);
    await record(0.02, 0.0002);
    const summary = await getOrgAiUsageSummary(ORG);
    assertEquals(summary.todayCostUsd, 0.0004);
    assertEquals(summary.todayCreditsConsumed, 2);
  });
});

Deno.test('changing the credit price does not change what was already spent today', async () => {
  await withUsageDb({}, async () => {
    await record(12, 2);
    settings.credit_unit_usd = 0.01;
    assertEquals((await getOrgAiUsageSummary(ORG)).todayCostUsd, 2);
    await gate();
  });
});

Deno.test('the charged cost never passes the real cost', async () => {
  await withUsageDb({}, async () => {
    await record(1, 5);
    assertEquals((await getOrgAiUsageSummary(ORG)).todayCostUsd, 1);
  });
});

Deno.test('property and per feature costs count the charged cost', async () => {
  await withUsageDb({}, async () => {
    await record(3, 2);
    const property = await getPropertyAiUsageSummary(PROPERTY, ORG);
    assertEquals([property.todayCostUsd, property.monthCostUsd], [2, 2]);
    const [byProperty] = await getOrgAiPropertyUsageBreakdown(ORG);
    assertEquals([byProperty.todayCostUsd, byProperty.monthCostUsd], [2, 2]);
    // A new credit price must not move what was already spent.
    settings.credit_unit_usd = 0.01;
    const byFeature = await getOrgAiUsageBreakdown(ORG);
    assertEquals([byFeature.today[0].chargedCostUsd, byFeature.month[0].chargedCostUsd], [2, 2]);
  });
});

Deno.test('an answer from the cache is charged nothing', async () => {
  await withUsageDb({}, async () => {
    await recordAiUsage({
      organizationId: ORG,
      feature: 'receipt_validation',
      provider: 'gemini',
      model: 'test-model',
      estimatedCostUsd: 0.0017,
      cacheHit: true,
    });
    assertEquals(events[0].charged_cost_usd, 0);
    assertEquals((await getOrgAiUsageSummary(ORG)).todayCostUsd, 0);
  });
});

Deno.test('an organization stops at its daily limit in charged cost', async () => {
  await withUsageDb({}, async () => {
    await record(10, 10);
    await assertRejects(gate, AiQuotaExceededError, 'Daily AI cost limit reached');
  });
});

Deno.test('a property stops at its own daily limit in charged cost', async () => {
  await withUsageDb({}, async () => {
    propertySettings = {
      property_id: PROPERTY,
      organization_id: ORG,
      enabled: true,
      daily_cost_usd_limit: 1,
    };
    const propertyGate = () => assertOrgAndPropertyAiQuota(ORG, PROPERTY, 'receipt_validation');
    await record(3, 0.5);
    await propertyGate();
    await record(3, 0.5);
    await assertRejects(
      propertyGate,
      AiQuotaExceededError,
      'Daily AI cost limit reached for this property'
    );
    await gate();
  });
});

Deno.test('guest voice calls get shorter as the charged cost nears the daily limit', async () => {
  await withUsageDb({}, async () => {
    const maxSeconds = async (chargedCostUsd: number) => {
      today.charged_cost_usd = chargedCostUsd;
      // Above the limit of 10: only the charged cost may shorten or refuse a call.
      today.estimated_cost_usd = 12;
      const { dailyCostRemaining } = await getOrgAiUsageSummary(ORG);
      return resolveVoiceReceptionistSessionBudget(540, dailyCostRemaining).effectiveMaxSeconds;
    };
    assertEquals(await maxSeconds(7), 540);
    assertEquals(await maxSeconds(7.01), 180);
    assertEquals(await maxSeconds(9), 180);
    assertEquals(await maxSeconds(9.01), 90);
    assertEquals(await maxSeconds(10), 0);
  });
});

Deno.test('the super admin list compares the charged cost with the daily limit', async () => {
  await withUsageDb({}, async () => {
    const filters = { search: '', planTier: '', profileCode: '', status: 'all' as const };
    const row = async () => (await loadMatrix({ ...filters, limit: 10, offset: 0 })).rows[0];
    await record(12, 9.5);
    assertEquals([(await row()).usage.todayCostUsd, (await row()).breach], [9.5, false]);
    await record(1, 0.5);
    assertEquals((await row()).breach, true);
  });
});
