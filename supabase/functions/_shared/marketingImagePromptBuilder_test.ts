/**
 * Deno tests for _shared/marketingImagePromptBuilder.ts — run with `deno test --allow-env`.
 * Plan: docs/workflow/in-progress/marketing-ai-image-quality-hardening.md (Phase 5)
 *
 * The fail-open test is the most important one in this file: a broken or slow
 * enhancement call must never break a paid image generation.
 */

import { assertEquals, assertMatch } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  amenitiesFromPropertySettings,
  buildStructuredImagePrompt,
  enhanceMarketingImagePrompt,
  buildImageEditPrompt,
  resolvePlatformIntent,
  type MarketingImagePropertyContext,
} from './marketingImagePromptBuilder.ts';
import { resetBreakersForTests } from './ai/chainRunner.ts';
import { resetKeyRotationForTests } from './ai/llmTransport.ts';

const realFetch = globalThis.fetch;

function restoreFetch() {
  globalThis.fetch = realFetch;
}

function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(vars)) {
    prev[k] = Deno.env.get(k);
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  const done = () => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  };
  return run().finally(done);
}

const PROPERTY: MarketingImagePropertyContext = {
  name: 'Azure North 1204',
  type: 'CONDO',
  city: 'San Fernando',
  residenceName: 'Azure North',
  maxGuests: 4,
  amenities: ['pool', 'gym', 'lounge'],
  brandColor: '#24a88e',
};

/** Keys travel in the x-goog-api-key header (never the URL). */
function apiKeyOf(init?: RequestInit): string | undefined {
  return (init?.headers as Record<string, string> | undefined)?.['x-goog-api-key'];
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const SCENE_TEXT =
  'A photorealistic wide shot of a sunlit condo living room, with a linen sofa, a low oak ' +
  'table and sheer curtains that soften the morning light, seen at eye level through a 24mm lens. ' +
  'Soft shadows fall across the wooden floor and a woven rug, a small plant stands by the window, and the ' +
  'city shows out of focus behind the glass.';
const SCENE = JSON.stringify({ allowed: true, scene: SCENE_TEXT });

/** A model answer that says it accepts or declines, with any text beside it. */
const verdict = (allowed: unknown, scene: string) => ({
  candidates: [{ content: { parts: [{ text: JSON.stringify({ allowed, scene }) }] } }],
});

Deno.test('resolvePlatformIntent: known aspect ratios get specific framing', () => {
  assertMatch(resolvePlatformIntent('1:1').framing, /feed post/i);
  assertMatch(resolvePlatformIntent('9:16').framing, /story|reel/i);
  assertMatch(resolvePlatformIntent('16:9').framing, /landscape/i);
});

Deno.test('resolvePlatformIntent: unknown aspect ratio falls back to a generic framing', () => {
  const result = resolvePlatformIntent('7:3');
  assertEquals(typeof result.framing, 'string');
  assertMatch(result.framing, /social media/i);
});

Deno.test(
  'buildStructuredImagePrompt: always includes the host prompt and platform framing',
  () => {
    const prompt = buildStructuredImagePrompt({
      prompt: 'bright living room',
      aspectRatio: '1:1',
      property: null,
    });
    assertMatch(prompt, /bright living room/);
    assertMatch(prompt, /feed post/i);
  }
);

Deno.test('buildStructuredImagePrompt: includes property context when provided', () => {
  const prompt = buildStructuredImagePrompt({
    prompt: 'bright living room',
    aspectRatio: '1:1',
    property: PROPERTY,
  });
  assertMatch(prompt, /Azure North 1204/);
  assertMatch(prompt, /Azure North/);
  assertMatch(prompt, /San Fernando/);
  assertMatch(prompt, /pool/);
  assertMatch(prompt, /#24a88e/);
  assertMatch(prompt, /palette hint/i);
});

Deno.test(
  'amenitiesFromPropertySettings: resolves enabled amenity ids and ignores the unused amenities key',
  () => {
    const labels = amenitiesFromPropertySettings({
      amenities: ['pool'],
      enabledAmenities: ['pool', 'wifi', 'custom-1'],
      customAmenities: [{ id: 'custom-1', name: 'Rooftop deck' }],
    });
    assertEquals(labels, ['Swimming Pool', 'WiFi', 'Rooftop deck']);
  }
);

Deno.test('amenitiesFromPropertySettings: empty or malformed settings yield no amenities', () => {
  assertEquals(amenitiesFromPropertySettings(null), []);
  assertEquals(amenitiesFromPropertySettings({ amenities: ['pool'] }), []);
  assertEquals(
    amenitiesFromPropertySettings({
      enabledAmenities: ['pool'],
      customAmenities: [{ id: 'x' }],
    }),
    ['Swimming Pool']
  );
});

Deno.test(
  'buildStructuredImagePrompt: omits the property line when there is nothing useful to say',
  () => {
    const empty: MarketingImagePropertyContext = {
      name: '',
      type: null,
      city: null,
      residenceName: null,
      maxGuests: null,
      amenities: [],
      brandColor: null,
    };
    const prompt = buildStructuredImagePrompt({
      prompt: 'bright living room',
      aspectRatio: '1:1',
      property: empty,
    });
    assertEquals(prompt.includes('Property context'), false);
  }
);

Deno.test('enhanceMarketingImagePrompt: no configured keys falls back without throwing', () =>
  withEnv(
    {
      GEMINI_API_KEY: undefined,
      GEMINI_API_KEYS: undefined,
      OPENAI_API_KEY: 'openai',
      AI_RESPONSE_CACHE_DISABLED: '1',
    },
    async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(jsonResponse([]));
      }) as typeof fetch;
      const result = await enhanceMarketingImagePrompt({
        organizationId: 'org-1',
        propertyId: 'prop-1',
        prompt: 'bright living room',
        aspectRatio: '1:1',
        property: PROPERTY,
        hasReferenceImages: false,
      });
      restoreFetch();
      assertEquals([result.enhanced, calls], [false, 0]);
      assertMatch(result.prompt, /bright living room/);
    }
  )
);

Deno.test('enhanceMarketingImagePrompt: uses the model output on a clean response', () =>
  withEnv(
    { GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined, AI_RESPONSE_CACHE_DISABLED: '1' },
    async () => {
      globalThis.fetch = (() =>
        Promise.resolve(
          jsonResponse({
            candidates: [
              {
                content: {
                  parts: [{ text: SCENE }],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 80, candidatesTokenCount: 40 },
          })
        )) as typeof fetch;

      try {
        const result = await enhanceMarketingImagePrompt({
          organizationId: 'org-1',
          propertyId: 'prop-1',
          prompt: 'bright living room',
          aspectRatio: '1:1',
          property: PROPERTY,
          hasReferenceImages: false,
        });
        assertEquals([result.enhanced, result.prompt], [true, SCENE_TEXT]);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test(
  'enhanceMarketingImagePrompt: fail-open on a network error - never throws, falls back to the structured prompt',
  () =>
    withEnv(
      { GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined, AI_RESPONSE_CACHE_DISABLED: '1' },
      async () => {
        globalThis.fetch = (() => Promise.reject(new Error('network down'))) as typeof fetch;

        try {
          const result = await enhanceMarketingImagePrompt({
            organizationId: 'org-1',
            propertyId: 'prop-1',
            prompt: 'bright living room',
            aspectRatio: '1:1',
            property: PROPERTY,
            hasReferenceImages: false,
          });
          assertEquals(result.enhanced, false);
          assertMatch(result.prompt, /bright living room/);
        } finally {
          restoreFetch();
        }
      }
    )
);

Deno.test('enhanceMarketingImagePrompt: fail-open on a non-ok provider response', () =>
  withEnv(
    { GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined, AI_RESPONSE_CACHE_DISABLED: '1' },
    async () => {
      globalThis.fetch = (() =>
        Promise.resolve(jsonResponse({ error: 'nope' }, 500))) as typeof fetch;

      try {
        const result = await enhanceMarketingImagePrompt({
          organizationId: 'org-1',
          propertyId: 'prop-1',
          prompt: 'bright living room',
          aspectRatio: '1:1',
          property: PROPERTY,
          hasReferenceImages: false,
        });
        assertEquals(result.enhanced, false);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('enhanceMarketingImagePrompt: fail-open when the model returns no usable text', () =>
  withEnv(
    { GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined, AI_RESPONSE_CACHE_DISABLED: '1' },
    async () => {
      globalThis.fetch = (() =>
        Promise.resolve(
          jsonResponse({ candidates: [{ content: { parts: [] } }] })
        )) as typeof fetch;

      try {
        const result = await enhanceMarketingImagePrompt({
          organizationId: 'org-1',
          propertyId: 'prop-1',
          prompt: 'bright living room',
          aspectRatio: '1:1',
          property: PROPERTY,
          hasReferenceImages: false,
        });
        assertEquals(result.enhanced, false);
        assertMatch(result.prompt, /bright living room/);
      } finally {
        restoreFetch();
      }
    }
  )
);

/** Every way a provider can refuse the prompt while it is being improved. */
const REFUSALS: Array<[string, unknown, number]> = [
  ['a blocked prompt', { promptFeedback: { blockReason: 'SAFETY' } }, 200],
  ['an undocumented block reason', { promptFeedback: { blockReason: 'OTHER' } }, 200],
  ['a policy finish', { candidates: [{ finishReason: 'PROHIBITED_CONTENT' }] }, 200],
  [
    'a policy finish after some text',
    { candidates: [{ finishReason: 'SAFETY', content: { parts: [{ text: 'A wide' }] } }] },
    200,
  ],
  [
    'an answer in words',
    {
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: "I'm sorry, I can't help with that." }] },
        },
      ],
    },
    200,
  ],
  ['a cut-off answer without text', { candidates: [{ finishReason: 'MAX_TOKENS' }] }, 200],
  ['an answer that is null', null, 200],
  ['an answer in an unknown shape', { candidates: [{ content: { parts: 'text' } }] }, 200],
  ['a blank answer', { candidates: [{ finishReason: 'STOP', content: { parts: [] } }] }, 200],
  ['a declined request', verdict(false, ''), 200],
  ['a declined request with a long explanation', verdict(false, SCENE_TEXT), 200],
  ['an answer that does not say it accepts', verdict('yes', SCENE_TEXT), 200],
  [
    'a refusal that quotes an accepted answer',
    { candidates: [{ content: { parts: [{ text: `I can't write ${SCENE}` }] } }] },
    200,
  ],
  ['a plain text scene', { candidates: [{ content: { parts: [{ text: SCENE_TEXT }] } }] }, 200],
  ['a 403 that does not say why', { error: { message: 'Request blocked.' } }, 403],
  ['a 400 policy error', { error: { message: 'Blocked by our safety system.' } }, 400],
  ['a 403 policy error', { error: { message: 'Violates the content policy.' } }, 403],
];

for (const [name, body, status] of REFUSALS) {
  Deno.test(`enhanceMarketingImagePrompt: ${name} is a refusal and asks nobody else`, () =>
    withEnv(
      {
        GEMINI_API_KEY: 'paid',
        GEMINI_API_KEYS: 'free-a,free-b',
        OPENAI_API_KEY: 'openai',
        AI_CHAIN_OVERRIDE_MARKETING_IMAGE_PROMPT_ENHANCE: 'gemini_free,gemini_paid,openai',
        AI_RESPONSE_CACHE_DISABLED: '1',
      },
      async () => {
        resetKeyRotationForTests();
        resetBreakersForTests();
        const modelCalls: string[] = [];
        globalThis.fetch = ((input: string | URL | Request) => {
          const url = String(input instanceof Request ? input.url : input);
          if (!/googleapis|openai/.test(url)) return Promise.resolve(jsonResponse([]));
          modelCalls.push(url);
          return Promise.resolve(jsonResponse(body, status));
        }) as typeof fetch;
        try {
          const result = await enhanceMarketingImagePrompt({
            organizationId: 'org-1',
            propertyId: 'prop-1',
            prompt: 'bright living room',
            aspectRatio: '1:1',
            property: PROPERTY,
            hasReferenceImages: false,
          });
          assertEquals(result.refusedBy, 'gemini');
          assertEquals(result.enhanced, false);
          assertEquals(modelCalls.length, 1);
        } finally {
          restoreFetch();
          resetBreakersForTests();
        }
      }
    )
  );
}

Deno.test("enhanceMarketingImagePrompt: a short accepted scene leaves the host's own words", () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: undefined, AI_RESPONSE_CACHE_DISABLED: '1' },
    async () => {
      resetBreakersForTests();
      globalThis.fetch = ((input: string | URL | Request) =>
        Promise.resolve(
          jsonResponse(
            String(input).includes('googleapis') ? verdict(true, 'A bright living room.') : []
          )
        )) as typeof fetch;
      try {
        const request = { prompt: 'bright living room', aspectRatio: '1:1', property: PROPERTY };
        assertEquals(
          await enhanceMarketingImagePrompt({
            ...request,
            organizationId: 'org-1',
            propertyId: 'prop-1',
            hasReferenceImages: false,
          }),
          { prompt: buildStructuredImagePrompt(request), enhanced: false }
        );
      } finally {
        restoreFetch();
        resetBreakersForTests();
      }
    }
  )
);

Deno.test('enhanceMarketingImagePrompt: an override works without a Gemini key', () =>
  withEnv(
    {
      GEMINI_API_KEY: undefined,
      GEMINI_API_KEYS: undefined,
      OPENAI_API_KEY: 'openai',
      AI_CHAIN_OVERRIDE_MARKETING_IMAGE_PROMPT_ENHANCE: 'openai',
      AI_RESPONSE_CACHE_DISABLED: '1',
    },
    async () => {
      resetBreakersForTests();
      globalThis.fetch = ((input: string | URL | Request) =>
        Promise.resolve(
          jsonResponse(
            String(input).includes('api.openai.com')
              ? { choices: [{ finish_reason: 'stop', message: { refusal: 'I cannot do that.' } }] }
              : []
          )
        )) as typeof fetch;
      try {
        const result = await enhanceMarketingImagePrompt({
          organizationId: 'org-1',
          propertyId: 'prop-1',
          prompt: 'bright living room',
          aspectRatio: '1:1',
          property: PROPERTY,
          hasReferenceImages: false,
        });
        assertEquals([result.enhanced, result.refusedBy], [false, 'openai']);
      } finally {
        restoreFetch();
        resetBreakersForTests();
      }
    }
  )
);

/**
 * Regression test for a real bug caught by live-key testing: the per-attempt
 * AbortController/timeout used to be created ONCE, outside the key-rotation loop,
 * so once that single shared deadline fired (even mid-request on an earlier key),
 * every subsequent `fetch` in the loop saw an already-aborted signal and failed
 * instantly — a single dead or slow key could starve every valid key behind it of
 * a genuine attempt. This proves rotation continues past a failing first key to a
 * working second one.
 */
Deno.test(
  'enhanceMarketingImagePrompt: rotates past a failing first key to a working second key',
  () =>
    withEnv(
      {
        GEMINI_API_KEY: undefined,
        GEMINI_API_KEYS: 'dead-key,good-key',
        AI_RESPONSE_CACHE_DISABLED: '1',
      },
      async () => {
        resetKeyRotationForTests();
        let call = 0;
        globalThis.fetch = ((_url: string, init?: RequestInit) => {
          const key = apiKeyOf(init);
          if (key) call += 1;
          if (key === 'dead-key') {
            // Gemini's real response for a bad key (HTTP 400 API_KEY_INVALID).
            return Promise.resolve(
              jsonResponse(
                { error: { message: 'API key not valid. Please pass a valid API key.' } },
                400
              )
            );
          }
          return Promise.resolve(
            jsonResponse({
              candidates: [{ content: { parts: [{ text: SCENE }] } }],
              usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20 },
            })
          );
        }) as typeof fetch;

        try {
          const result = await enhanceMarketingImagePrompt({
            organizationId: 'org-1',
            propertyId: 'prop-1',
            prompt: 'bright living room',
            aspectRatio: '1:1',
            property: PROPERTY,
            hasReferenceImages: false,
          });
          assertEquals(call, 2);
          assertEquals(result.enhanced, true);
          assertMatch(result.prompt, /photorealistic/i);
        } finally {
          restoreFetch();
        }
      }
    )
);

/**
 * The other half of the same regression: a key whose fetch throws (not just a
 * non-ok response — e.g. a timeout abort) must not poison the remaining keys in
 * the loop either, since each attempt now owns its own controller.
 */
Deno.test(
  'enhanceMarketingImagePrompt: rotates past a key whose fetch throws to a working second key',
  () =>
    withEnv(
      {
        GEMINI_API_KEY: undefined,
        GEMINI_API_KEYS: 'throwing-key,good-key',
        AI_RESPONSE_CACHE_DISABLED: '1',
      },
      async () => {
        resetKeyRotationForTests();
        let call = 0;
        globalThis.fetch = ((_url: string, init?: RequestInit) => {
          const key = apiKeyOf(init);
          if (key) call += 1;
          if (key === 'throwing-key') {
            return Promise.reject(new Error('The signal has been aborted'));
          }
          return Promise.resolve(
            jsonResponse({
              candidates: [{ content: { parts: [{ text: SCENE }] } }],
              usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 20 },
            })
          );
        }) as typeof fetch;

        try {
          const result = await enhanceMarketingImagePrompt({
            organizationId: 'org-1',
            propertyId: 'prop-1',
            prompt: 'bright living room',
            aspectRatio: '1:1',
            property: PROPERTY,
            hasReferenceImages: false,
          });
          assertEquals(call, 2);
          assertEquals(result.enhanced, true);
        } finally {
          restoreFetch();
        }
      }
    )
);

Deno.test('buildImageEditPrompt frames a refinement as an edit of the first reference', () => {
  const prompt = buildImageEditPrompt({ instruction: '  make it evening ', aspectRatio: '1:1' });
  assertMatch(prompt, /^Edit the first reference image/);
  assertMatch(prompt, /Change only this: make it evening\n/);
  assertMatch(prompt, /Keep the room/);
  assertMatch(prompt, /feed post/i);
});
