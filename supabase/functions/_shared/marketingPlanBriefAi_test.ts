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

/** Answers like Gemini did in the live eval: every key it was given, cut at the first colon. */
function stubModelThatCutsKeys(): void {
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => {
    const keys = [...String(init?.body ?? '').matchAll(/itemKey=([^\s|\\]+)/g)].map((m) => m[1]);
    const items = keys.map((key) => ({
      itemKey: key.split(':')[0],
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
      })
    );
  }) as typeof fetch;
}

Deno.test('draftPlanBriefs - keeps every brief when the model shortens item keys', async () => {
  const realFetch = globalThis.fetch;
  const savedKeys = Deno.env.get('GEMINI_API_KEYS');
  Deno.env.set('GEMINI_API_KEYS', 'free1');
  Deno.env.set('AI_RESPONSE_CACHE_DISABLED', '1');
  resetKeyRotationForTests();
  resetBreakersForTests();
  stubModelThatCutsKeys();
  try {
    const result = await draftPlanBriefs(
      {
        propertyName: 'Casa Azul 1204',
        area: 'Tagaytay',
        amenities: ['Pool'],
        language: 'en',
        tone: 'warm',
        horizonEnd: '2026-12-09',
        items: ITEMS,
      },
      { organizationId: null }
    );
    assertEquals(
      [...result.copies.keys()],
      ITEMS.map((item) => item.key)
    );
    assertEquals(result.rejected, 0);
  } finally {
    globalThis.fetch = realFetch;
    if (savedKeys === undefined) Deno.env.delete('GEMINI_API_KEYS');
    else Deno.env.set('GEMINI_API_KEYS', savedKeys);
    Deno.env.delete('AI_RESPONSE_CACHE_DISABLED');
  }
});
