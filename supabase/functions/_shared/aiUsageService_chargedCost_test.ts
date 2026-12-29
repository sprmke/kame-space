/**
 * Charged cost (what the host pays) versus real cost (what the platform pays), from the recorded
 * call to the daily limits (#935, #973).
 */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { aiErrorResponse } from './ai/aiErrorResponse.ts';
import { loadMatrix } from './aiLimitAdmin.ts';
import { clearAiLimitCache } from './aiLimitResolver.ts';
import {
  AiQuotaExceededError,
  assertOrgAndPropertyAiQuota,
  getOrgAiUsageSummary,
  recordAiUsage,
  recordAiUsagePlatformOnly,
} from './aiUsageService.ts';
import { resolveVoiceReceptionistSessionBudget } from './voiceReceptionistService.ts';

const ORG = 'org-1';
const ENV_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'AI_PLATFORM_DAILY_COST_USD_CAP',
  'POSTHOG_API_KEY',
  'POSTHOG_HOST',
];

type Settings = Record<string, unknown>;

let settings: Settings = {};
let today = freshDay();
let absorbedCostUsd = 0;
let limitEvents = 0;
let absorbedDelayMs = 0;
let absorbedSignal: AbortSignal | null | undefined;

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
  if (url.startsWith('https://posthog.test')) {
    limitEvents += 1;
    return Promise.resolve(Response.json({ status: 1 }));
  }
  if (url.includes('/rpc/increment_ai_platform_usage_daily')) {
    const body = JSON.parse(String(init?.body));
    today.call_count += body.p_call_count;
    today.estimated_cost_usd += body.p_estimated_cost_usd;
    today.charged_cost_usd += body.p_charged_cost_usd;
    today.credits_consumed += body.p_credits_consumed;
    return Promise.resolve(Response.json(null));
  }
  if (url.includes('/rpc/add_ai_platform_absorbed_cost')) {
    absorbedSignal = init?.signal;
    return new Promise((resolve) =>
      setTimeout(() => {
        absorbedCostUsd += JSON.parse(String(init?.body)).p_cost_usd;
        resolve(Response.json(null));
      }, absorbedDelayMs)
    );
  }
  let rows: unknown[] = [];
  if (url.includes('/ai_platform_global_settings')) rows = [settings];
  if (url.includes('/ai_platform_usage_daily')) rows = [today];
  if (url.includes('/ai_platform_absorbed_cost_daily')) rows = [{ cost_usd: absorbedCostUsd }];
  if (url.includes('/organizations')) rows = [{ id: ORG, name: 'Test org', slug: 'test-org' }];
  return Promise.resolve(Response.json(rows));
}

async function withUsageDb(overrides: Settings, fn: () => Promise<void>) {
  const realFetch = globalThis.fetch;
  const saved = ENV_KEYS.map((key) => [key, Deno.env.get(key)] as const);
  Deno.env.set('SUPABASE_URL', 'https://db.test');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY', 'test');
  Deno.env.set('AI_PLATFORM_DAILY_COST_USD_CAP', '0');
  Deno.env.set('POSTHOG_API_KEY', 'test');
  Deno.env.set('POSTHOG_HOST', 'https://posthog.test');
  clearAiLimitCache();
  settings = { id: 1, credit_unit_usd: 0.001, default_daily_cost_usd_limit: 10, ...overrides };
  today = freshDay();
  absorbedCostUsd = 0;
  limitEvents = 0;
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

Deno.test('an organization stops at its daily limit in charged cost', async () => {
  await withUsageDb({}, async () => {
    await record(10, 10);
    await assertRejects(gate, AiQuotaExceededError, 'Daily AI cost limit reached');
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

Deno.test('an organization stops at 3 times its daily limit in real cost', async () => {
  await withUsageDb({}, async () => {
    await record(29.99, 2);
    await gate();

    await record(0.01, 0.001);
    await assertRejects(gate, AiQuotaExceededError, 'Daily AI limit reached');
    const summary = await getOrgAiUsageSummary(ORG);
    assertEquals([summary.todayCostUsd, summary.quotaExceeded], [2.001, false]);
  });
});

Deno.test('only the daily limit refusal offers an upgrade, not the real-cost stop', async () => {
  const offersUpgrade = async () => {
    const err = await assertRejects(gate, AiQuotaExceededError);
    const res = await aiErrorResponse(new Request('https://db.test'), err, 'test');
    return [res.status, (await res.json()).upgradeHook];
  };
  await withUsageDb({}, async () => {
    await record(30, 2);
    assertEquals(await offersUpgrade(), [429, false]);
  });
  await withUsageDb({}, async () => {
    await record(10, 10);
    assertEquals(await offersUpgrade(), [429, true]);
    // Both reached: the host's own limit answers first, as before. A higher limit raises both.
    await record(20, 0);
    assertEquals(await offersUpgrade(), [429, true]);
  });
  await withUsageDb({ default_daily_credit_limit: 100 }, async () => {
    await record(30, 2);
    assertEquals(await offersUpgrade(), [429, true]);
  });
});

Deno.test('the real-cost stop is not reported as a credit limit reached', async () => {
  await withUsageDb({}, async () => {
    await record(30, 2);
    await assertRejects(gate, AiQuotaExceededError);
    assertEquals(limitEvents, 0);
    await record(8, 8);
    await assertRejects(gate, AiQuotaExceededError);
    assertEquals(limitEvents, 1);
  });
});

Deno.test("the real-cost stop follows the organization's own limit", async () => {
  await withUsageDb({ default_daily_cost_usd_limit: 0.1 }, async () => {
    await record(0.3, 0.05);
    await assertRejects(gate, AiQuotaExceededError, 'Daily AI limit reached');
  });
});

Deno.test('a call the platform absorbs counts toward the stop and never the host', async () => {
  await withUsageDb({}, async () => {
    await recordAiUsagePlatformOnly({
      organizationId: ORG,
      feature: 'marketing_image_prompt_enhance',
      provider: 'gemini',
      model: 'test-model',
      estimatedCostUsd: 30,
    });
    const summary = await getOrgAiUsageSummary(ORG);
    assertEquals(
      [summary.todayCostUsd, summary.monthCostUsd, summary.todayCreditsConsumed],
      [0, 0, 0]
    );
    assertEquals([today.call_count, today.estimated_cost_usd], [0, 0]);
    await assertRejects(gate, AiQuotaExceededError, 'Daily AI limit reached');
  });
});

Deno.test(
  'a slow absorbed cost write holds the caller 2 seconds at most, then counts',
  async () => {
    await withUsageDb({}, async () => {
      absorbedDelayMs = 3_500;
      const startedAt = Date.now();
      await recordAiUsagePlatformOnly({
        organizationId: ORG,
        feature: 'marketing_image_prompt_enhance',
        provider: 'gemini',
        model: 'test-model',
        estimatedCostUsd: 30,
      });
      const waitedMs = Date.now() - startedAt;
      absorbedDelayMs = 0;
      assert(waitedMs >= 1_900 && waitedMs < 3_000, `${waitedMs} ms`);
      await assertRejects(gate, AiQuotaExceededError, 'Daily AI limit reached');
    });
  }
);

Deno.test('a stuck absorbed cost write refuses the next call after 2 seconds', async () => {
  await withUsageDb({}, async () => {
    absorbedDelayMs = 4_500;
    await recordAiUsagePlatformOnly({
      organizationId: ORG,
      feature: 'marketing_image_prompt_enhance',
      provider: 'gemini',
      model: 'test-model',
      estimatedCostUsd: 1,
    });
    absorbedDelayMs = 0;
    await assertRejects(gate, Error, 'timed out');
    assert(absorbedSignal instanceof AbortSignal, 'a hung write must end');
    await new Promise((resolve) => setTimeout(resolve, 700));
    await gate();
  });
});

Deno.test('turning quotas off also lifts the real-cost stop', async () => {
  await withUsageDb({ enforce_quotas: false }, async () => {
    await record(50, 2);
    await gate();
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
