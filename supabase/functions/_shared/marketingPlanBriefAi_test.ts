/**
 * Plan brief AI pass with a stubbed model (no network, no org). Issue #885: Gemini cut each
 * `itemKey` at the colon (`weekend_open:2026-11-13` came back as `weekend_open`), so the guard
 * rejected every brief.
 */
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { resetBreakersForTests } from './ai/chainRunner.ts';
import { resetKeyRotationForTests } from './ai/llmTransport.ts';
import {
  draftPlanBriefs,
  type PlanBriefItemInput,
  rewritePlanBrief,
} from './marketingPlanBriefAi.ts';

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

type StubAnswer = { title: string; hook: string; message: string; cta: string; summary: string };

const PLAIN_ANSWER: StubAnswer = {
  title: 'Open this weekend',
  hook: 'Two nights open',
  message: 'Book a quiet stay with us.',
  cta: 'Message us',
  summary: 'A short plan.',
};

/** Prompt bodies the stub model received in the current run. */
let sentBodies: string[] = [];

/** A stub model that answers each item with `answerKey(key it was given)`. */
function stubModel(
  answerKey: (key: string) => string,
  extraIds: string[],
  answer: StubAnswer
): void {
  const { summary, ...copy } = answer;
  sentBodies = [];
  globalThis.fetch = ((_input: string | URL | Request, init?: RequestInit) => {
    sentBodies.push(String(init?.body ?? ''));
    const keys = [...String(init?.body ?? '').matchAll(/itemKey=([^\s|\\]+)/g)].map((m) => m[1]);
    const items = [...keys.map(answerKey), ...extraIds].map((itemKey) => ({
      itemKey,
      ...copy,
    }));
    const text = JSON.stringify({ summary, items });
    return Promise.resolve(
      Response.json({
        candidates: [{ content: { parts: [{ text }] } }],
        usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5 },
      })
    );
  }) as typeof fetch;
}

const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'AI_RESPONSE_CACHE_DISABLED',
  'AI_CHAIN_OVERRIDE_MARKETING_PLAN_BRIEF',
] as const;

async function withStub<T>(
  run: () => Promise<T>,
  answer: Partial<StubAnswer> = {},
  answerKey: (key: string) => string = (key) => key,
  extraIds: string[] = []
): Promise<T> {
  const realFetch = globalThis.fetch;
  const saved = ENV_KEYS.map((k) => [k, Deno.env.get(k)] as const);
  Deno.env.set('GEMINI_API_KEYS', 'free1');
  Deno.env.set('AI_RESPONSE_CACHE_DISABLED', '1');
  Deno.env.delete('AI_CHAIN_OVERRIDE_MARKETING_PLAN_BRIEF');
  resetKeyRotationForTests();
  resetBreakersForTests();
  stubModel(answerKey, extraIds, { ...PLAIN_ANSWER, ...answer });
  try {
    return await run();
  } finally {
    globalThis.fetch = realFetch;
    for (const [k, v] of saved) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

function draft(propertyName: string, items: PlanBriefItemInput[]) {
  return draftPlanBriefs(
    {
      propertyName,
      area: 'Tagaytay',
      amenities: ['Pool'],
      language: 'en',
      tone: 'warm',
      horizonEnd: '2026-12-09',
      items,
    },
    { organizationId: null }
  );
}

function draftWith(
  answerKey: (key: string) => string,
  items: PlanBriefItemInput[] = ITEMS,
  extraIds: string[] = []
) {
  return withStub(() => draft('Casa Azul', items), {}, answerKey, extraIds);
}

/** Copy saved for the weekend item (Nov 13 and 14 open, from 3200), or null when rejected. */
async function savedCopy(propertyName: string, answer: Partial<StubAnswer>) {
  const result = await withStub(() => draft(propertyName, [ITEMS[0]]), answer);
  return result.copies.get(ITEMS[0].key) ?? null;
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

Deno.test('property name - a numbered name goes into the checked copy (#900)', async () => {
  const copy = await savedCopy('Azure North 1204', {
    title: 'Stay at [property]',
    hook: "[property]'s open weekend",
    message: 'Nov 13 and Nov 14 are open at [Property], from 3200.',
  });
  assertEquals(copy, {
    title: 'Stay at Azure North 1204',
    hook: "Azure North 1204's open weekend",
    message: 'Nov 13 and Nov 14 are open at Azure North 1204, from 3200.',
    cta: 'Message us',
  });
});

Deno.test('property name - the model never sees it', async () => {
  await savedCopy('Azure North 1204', {});
  assertEquals(sentBodies.length, 1);
  assertEquals(sentBodies[0].includes('Azure North'), false);
  assertEquals(sentBodies[0].includes('1204'), false);
  assertEquals(sentBodies[0].includes('Property: [property]'), true);
});

Deno.test('property name - it never excuses a claim in the copy (#1046)', async () => {
  for (const [propertyName, message] of [
    ['12/04 Staycation', 'Book your 12/04 staycation.'],
    ['5,000 Staycation', '₱3,200–5,000 staycation rates.'],
    ['Casa 7', 'Book Casa 7-night stays.'],
    ['Unit 7', 'Unit 7—9 nights open.'],
    ['Unit 7', 'Unit 7 to 9 nights open.'],
    ['Studio 500', 'Studio 500 pesos a night.'],
    ['Unit 50', 'Unit 50 off this week.'],
    ['Unit 1', 'Unit 1,500 a night.'],
    ['500 Staycation', 'A PHP 500 staycation deal.'],
    ['May 15 Staycation', 'Book your May 15 staycation.'],
    ['3 Nights Staycation', 'Only 3 nights open.'],
    ['1204', 'Only 1204 a night.'],
  ]) {
    assertEquals(await savedCopy(propertyName, { message }), null, message);
  }
});

Deno.test('property name - a placeholder that would join a claim is rejected', async () => {
  for (const [propertyName, message] of [
    ['Casa 7', 'Book [property]-night stays.'],
    ['Casa 7', 'Enjoy [property] nights with us.'],
    ['5,000 Staycation', 'From ₱[property] rates.'],
    ['5,000 Staycation', 'Rates of ₱3,200–[property].'],
    ['5,000 Staycation', 'Rates of 3,200 to [property].'],
    ['5,000 Staycation', 'Rates of 3,200 and [property].'],
    ['Studio 12', '[property]% off this week.'],
    ['Studio 500', '[property] pesos a night.'],
    ['Unit 1', '[property],500 a night.'],
    ['Casa 1', 'Rates from [property] to 3,200.'],
    ['Casa 1', 'Rates from [property] to ₱3,200.'],
    ['Casa 1', 'Rates from [property] to PHP 3,200.'],
    ['Casa 1', 'Rates from [property] to P3,200.'],
    ['Casa 13', 'Open [property] to Nov 14.'],
    ['Unit 5B', 'Only [property] nights.'],
    ['Casa 1', 'Only [property] – 2 nights left.'],
    ['Casa 13', 'Open [property] hanggang 14.'],
    ['Casa 1204', 'Rates from [property] per night.'],
    ['Casa 1204', 'Only [property] a night.'],
    ['5,000 Staycation', 'Rates from [property].'],
    ['Casa 17', 'Only [property] available nights.'],
    ['Casa 5', '[property] stars.'],
    ['Casa 7', 'Enjoy [property] gabi.'],
    ['Casa 7', 'Open [property] until 14.'],
    ['Casa 7', '[property] hours of fun.'],
    ['Casa 13', 'Open [property] of November.'],
    ['Casa 7', 'Only [property], per night.'],
    ['Casa 7', 'Only "[property]" nights.'],
    ['Casa 7', 'Enjoy [property] na gabi.'],
    ['Casa 7', 'Enjoy [property] araw.'],
    ['Studio 500', '[property] piso lang.'],
    ['13 Residences', 'Open Nov [property].'],
    ['Casa 13', 'Open [property] November.'],
    ['May', 'Book [property] 13.'],
    ['Casa May', 'Book [property] 13.'],
  ]) {
    assertEquals(await savedCopy(propertyName, { message }), null, message);
  }
});

Deno.test('property name - a name that is only numbers, dates or units never goes in', async () => {
  for (const propertyName of [
    '1204',
    '12-04',
    'May 15',
    '15th May',
    '3 Nights',
    'P500',
    'PHP 500',
    'From 500',
  ]) {
    const copy = await savedCopy(propertyName, { message: 'Stay at [property].' });
    assertEquals(copy, null, propertyName);
    // The model is told not to name the property, so its items are not lost.
    assertEquals(sentBodies[0].includes('[property]'), false, propertyName);
    assertEquals(sentBodies[0].includes('Do not name the property'), true, propertyName);
  }
});

Deno.test('property name - ordinary copy around the name is kept', async () => {
  for (const [message, saved] of [
    ['Stay at [property] on Nov 13 and Nov 14.', 'Stay at Casa 7 on Nov 13 and Nov 14.'],
    ['This November, [property] is open.', 'This November, Casa 7 is open.'],
    ['Stay at [property] for 3200 per night.', 'Stay at Casa 7 for 3200 per night.'],
    ['Swim sa [property] ngayong Nov 13.', 'Swim sa Casa 7 ngayong Nov 13.'],
    ['Stay at [property]! Two nights open.', 'Stay at Casa 7! Two nights open.'],
    ["See [property]'s pool, then relax.", "See Casa 7's pool, then relax."],
    ['At [property], the pool is yours.', 'At Casa 7, the pool is yours.'],
  ]) {
    assertEquals((await savedCopy('Casa 7', { message }))?.message, saved);
  }
});

Deno.test('property name - brackets that are not a placeholder are left alone', async () => {
  const copy = await savedCopy('Casa Azul', { title: '[Weekend Escape]' });
  assertEquals(copy?.title, '[Weekend Escape]');
});

Deno.test('property name - no placeholder text is ever saved', async () => {
  for (const message of [
    'Stay at [property name].',
    'Stay at {property}.',
    'Stay at [property.',
    'Stay at [name].',
    'Stay at property].',
    'Stay at <property>.',
  ]) {
    assertEquals(await savedCopy('Casa Azul', { message }), null, message);
  }
  assertEquals(await savedCopy('  ', { message: 'Stay at [property].' }), null);
});

Deno.test(
  'property name - copy that is too long with the name in is rejected, not cut',
  async () => {
    const title = 'A weekend away at [property]';
    assertEquals((await savedCopy('Azure North 1204', { title }))?.title.length, 34);
    assertEquals(await savedCopy('Azure North Residences 1204', { title }), null);
    // 42 characters with the placeholder, 36 with the name.
    assertEquals(
      (await savedCopy('Loft', { title: 'Find a quiet weekend retreat at [property]' }))?.title,
      'Find a quiet weekend retreat at Loft'
    );
  }
);

Deno.test('property name - it goes into the plan summary, or the summary is dropped', async () => {
  const summaryFor = async (summary: string) =>
    (await withStub(() => draft('Azure North 1204', [ITEMS[0]]), { summary })).summary;
  assertEquals(
    await summaryFor('Fill the open weekend at [property].'),
    'Fill the open weekend at Azure North 1204.'
  );
  assertEquals(await summaryFor('Fill [property]-night gaps.'), '');
});

Deno.test('property name - a rewrite hides it from the model and puts it back', async () => {
  const rewrite = (answer: Partial<StubAnswer>) =>
    withStub(
      () =>
        rewritePlanBrief(
          {
            propertyName: 'Azure North 1204',
            amenities: [],
            language: 'en',
            claim: ITEMS[0].claims,
            itemKey: ITEMS[0].key,
            title: 'Weekend at Azure North 1204',
            evidence: ITEMS[0].evidence,
            instruction: 'shorter',
          },
          { organizationId: null }
        ),
      answer
    );
  const kept = await rewrite({ title: '[property] is open' });
  assertEquals(kept?.copy.title, 'Azure North 1204 is open');
  assertEquals(sentBodies[0].includes('Existing title: Weekend at [property].'), true);
  assertEquals(sentBodies[0].includes('1204'), false);
  assertEquals(await rewrite({ title: 'Azure North 1204 is open' }), null);
  assertEquals(await rewrite({ message: 'Only [property] per night.' }), null);
});

Deno.test('property name - a rewrite only hides whole-word matches in the title', async () => {
  await withStub(() =>
    rewritePlanBrief(
      {
        propertyName: 'Casa',
        amenities: [],
        language: 'en',
        claim: ITEMS[0].claims,
        itemKey: ITEMS[0].key,
        title: 'Casablanca weekend at Casa',
        evidence: ITEMS[0].evidence,
        instruction: 'shorter',
      },
      { organizationId: null }
    )
  );
  assertEquals(sentBodies[0].includes('Casablanca weekend at [property]'), true);
});
