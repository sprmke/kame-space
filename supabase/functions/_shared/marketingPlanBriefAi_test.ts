/**
 * Plan brief AI pass with a stubbed model (no network, no org). Issue #885: Gemini cut each
 * `itemKey` at the colon (`weekend_open:2026-11-13` came back as `weekend_open`), so the guard
 * rejected every brief.
 */
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { resetBreakersForTests } from './ai/chainRunner.ts';
import { resetKeyRotationForTests } from './ai/llmTransport.ts';
import { draftPlanBriefs, type PlanBriefItemInput } from './marketingPlanBriefAi.ts';

const ITEMS: PlanBriefItemInput[] = [
  {
    key: 'weekend_open:2026-11-13',
    opportunityType: 'weekend_open',
    format: 'reel',
    channel: 'facebook_page',
    evidence: 'Both nights that weekend are open (Nov 13, Nov 14).',
    claims: { openNights: ['2026-11-13', '2026-11-14'], rateFrom: 3200 },
  },
  {
    key: 'rating_milestone:2026-11',
    opportunityType: 'rating_milestone',
    format: 'post',
    channel: 'instagram',
    evidence: 'Average rating 4.9 from 38 reviews.',
    claims: { rating: { avg: 4.9, count: 38 } },
  },
];

/** A stub model that answers each item with `answerKey(key it was given)`. */
function stubModel(
  answerKey: (key: string) => string,
  extraIds: string[],
  geminiDown: boolean
): void {
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (geminiDown && new URL(url).hostname === 'generativelanguage.googleapis.com') {
      return Promise.resolve(new Response('down', { status: 503 }));
    }
    const keys = [...String(init?.body ?? '').matchAll(/itemKey=([^\s|\\]+)/g)].map((m) => m[1]);
    const items = [...keys.map(answerKey), ...extraIds].map((itemKey) => ({
      itemKey,
      title: 'Open this weekend',
      hook: 'Two nights open',
      message: 'Book a quiet stay with us.',
      cta: 'Message us',
    }));
    const text = JSON.stringify({ summary: 'A short plan.', items });
    return Promise.resolve(
      Response.json({
        candidates: [{ content: { parts: [{ text }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
        // The same answer in OpenAI's shape.
        choices: [{ message: { content: text }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 5 },
      })
    );
  }) as typeof fetch;
}

const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'OPENAI_API_KEY',
  'GEMINI_MODEL_OVERRIDE',
  'GEMINI_MODEL_OVERRIDE_MARKETING_PLAN_BRIEF',
  'AI_RESPONSE_CACHE_DISABLED',
  'AI_CHAIN_OVERRIDE_MARKETING_PLAN_BRIEF',
] as const;

async function draftWith(
  answerKey: (key: string) => string,
  items: PlanBriefItemInput[] = ITEMS,
  extraIds: string[] = [],
  geminiDown = false
) {
  const realFetch = globalThis.fetch;
  const saved = ENV_KEYS.map((k) => [k, Deno.env.get(k)] as const);
  Deno.env.set('GEMINI_API_KEYS', 'free1');
  Deno.env.set('OPENAI_API_KEY', 'test');
  Deno.env.set('AI_RESPONSE_CACHE_DISABLED', '1');
  Deno.env.delete('GEMINI_MODEL_OVERRIDE');
  Deno.env.delete('GEMINI_MODEL_OVERRIDE_MARKETING_PLAN_BRIEF');
  Deno.env.set('AI_CHAIN_OVERRIDE_MARKETING_PLAN_BRIEF', 'gemini_free,openai');
  resetKeyRotationForTests();
  resetBreakersForTests();
  stubModel(answerKey, extraIds, geminiDown);
  try {
    return await draftPlanBriefs(
      {
        propertyName: 'Casa Azul',
        area: 'Tagaytay',
        amenities: ['Pool'],
        language: 'en',
        tone: 'warm',
        horizonEnd: '2026-12-09',
        items,
      },
      { organizationId: null }
    );
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of saved) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test('draftPlanBriefs - keeps every brief when the model shortens item keys', async () => {
  // Gemini's answer in the live eval: every key it was given, cut at the first colon.
  const result = await draftWith((key) => key.split(':')[0]);
  assertEquals(
    [...result.copies.keys()],
    ITEMS.map((item) => item.key)
  );
  assertEquals(result.rejected, 0);
});

Deno.test('draftPlanBriefs - an id the model made up is still rejected', async () => {
  const result = await draftWith((key) => (key === 'item1' ? 'item9' : key));
  assertEquals([...result.copies.keys()], [ITEMS[1].key]);
  assertEquals(result.rejected, 1);
});

Deno.test('draftPlanBriefs - a planner key the model was never given is rejected', async () => {
  const result = await draftWith((key) => (key === 'item1' ? ITEMS[0].key : key));
  assertEquals([...result.copies.keys()], [ITEMS[1].key]);
  assertEquals(result.rejected, 1);
});

Deno.test('draftPlanBriefs - an item left out of a long prompt gets no AI copy', async () => {
  const long = Array.from({ length: 40 }, (_, i) => ({
    ...ITEMS[0],
    key: `weekend_open:${i}`,
    evidence: 'Both nights that weekend are open. '.repeat(8),
  }));
  // The model answers every item it saw, then guesses the id of the last one, which was cut.
  const result = await draftWith((key) => key, long, ['item40']);
  assertEquals(result.copies.has('weekend_open:0'), true);
  assertEquals(result.copies.has('weekend_open:39'), false);
  assertEquals(result.rejected, 1);
});

Deno.test('draftPlanBriefs - reports the model that answered', async () => {
  assertEquals((await draftWith((key) => key)).model, 'gemini-3.5-flash-lite');
  assertEquals((await draftWith((key) => key, ITEMS, [], true)).model, 'gpt-5.4-mini');
});
