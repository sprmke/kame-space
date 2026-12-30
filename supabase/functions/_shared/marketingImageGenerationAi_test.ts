/**
 * Deno tests for _shared/marketingImageGenerationAi.ts — run with `deno test --allow-env`.
 * Plan: docs/workflow/in-progress/marketing-ai-image-quality-hardening.md (Phase 5)
 *
 * `fetch` is stubbed so no network is hit — same pattern as captcha_test.ts.
 */

import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import { getMarketingImageModel, type AiImageModelConfig } from './aiModelRouter.ts';
import {
  GenerationOutputError,
  GenerationProviderError,
  GenerationSafetyError,
  generateMarketingImage,
  imageCreditCapUsd,
  isGenerationSafetyError,
  openAiImageSize,
} from './marketingImageGenerationAi.ts';
import {
  HOST_FACING_BUSY,
  HOST_FACING_GENERATION_FAILED,
  toHostFacingError,
} from './hostFacingError.ts';
import { estimateImageCostUsd } from './marketingGenerationPricing.ts';
import { isDegenerateGeneratedImage } from './marketingGenerationStorage.ts';
import { buildSolidColorPng } from './pngTestFixtures.ts';
import { resetKeyRotationForTests } from './ai/llmTransport.ts';
import {
  resetProviderBudgetForTests,
  setProviderSpendReaderForTests,
} from './ai/providerBudget.ts';

const realFetch = globalThis.fetch;

function restoreFetch() {
  globalThis.fetch = realFetch;
}

/** Unset unless a test sets them; with no database, spend writes never reach the stubbed fetch. */
const CLEARED = {
  OPENAI_API_KEY: undefined,
  AI_BUDGET_USD_OPENAI: undefined,
  SUPABASE_URL: undefined,
  SUPABASE_SERVICE_ROLE_KEY: undefined,
};

function withEnv(vars: Record<string, string | undefined>, run: () => Promise<void>) {
  const prev: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries({ ...CLEARED, ...vars })) {
    prev[k] = Deno.env.get(k);
    if (v === undefined) Deno.env.delete(k);
    else Deno.env.set(k, v);
  }
  resetKeyRotationForTests();
  const done = () => {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  };
  return run().finally(done);
}

const toBase64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));

const PNG_BYTES = new Uint8Array(await buildSolidColorPng(64, 64, [0, 0, 0], true));
const PNG_BASE64 = toBase64(PNG_BYTES);

const CONFIG: AiImageModelConfig = {
  model: 'gemini-3.1-flash-image',
  tier: 'flash',
  inputUsdPer1M: 0.5,
  outputUsdPer1M: 60,
  defaultMaxOutputTokens: 8192,
  thinkingBudget: 0,
  timeoutMs: 45_000,
  maxReferenceImages: 14,
  openAiQuality: 'medium',
  allowedSizes: ['1K'],
  allowedAspectRatios: ['1:1'],
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function imageResponseBody(base64 = PNG_BASE64) {
  return {
    candidates: [
      {
        finishReason: 'STOP',
        content: { parts: [{ inlineData: { mimeType: 'image/png', data: base64 } }] },
      },
    ],
    usageMetadata: { promptTokenCount: 120, candidatesTokenCount: 4 },
  };
}

Deno.test('generateMarketingImage: returns bytes + usage on a clean response', () =>
  withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined }, async () => {
    let calls = 0;
    globalThis.fetch = ((_url: string) => {
      calls += 1;
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;

    try {
      const result = await generateMarketingImage({
        config: CONFIG,
        prompt: 'a bright living room',
        aspectRatio: '1:1',
        imageSize: '1K',
        references: [],
      });
      assertEquals(calls, 1);
      assertEquals(result.mimeType, 'image/png');
      assertEquals(result.inputTokens, 120);
      assertEquals(result.outputTokens, 4);
      assertEquals(result.model, CONFIG.model);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: promptFeedback.blockReason -> GenerationSafetyError', () =>
  withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined }, async () => {
    globalThis.fetch = (() =>
      Promise.resolve(jsonResponse({ promptFeedback: { blockReason: 'SAFETY' } }))) as typeof fetch;

    try {
      await assertRejects(
        () =>
          generateMarketingImage({
            config: CONFIG,
            prompt: 'anything',
            aspectRatio: '1:1',
            imageSize: '1K',
            references: [],
          }),
        GenerationSafetyError
      );
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: finishReason IMAGE_SAFETY -> GenerationSafetyError', () =>
  withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined }, async () => {
    globalThis.fetch = (() =>
      Promise.resolve(
        jsonResponse({ candidates: [{ finishReason: 'IMAGE_SAFETY', content: { parts: [] } }] })
      )) as typeof fetch;

    try {
      const err = await generateMarketingImage({
        config: CONFIG,
        prompt: 'anything',
        aspectRatio: '1:1',
        imageSize: '1K',
        references: [],
      }).catch((e) => e);
      assertEquals(isGenerationSafetyError(err), true);
    } finally {
      restoreFetch();
    }
  })
);

for (const finishReason of [
  'SAFETY',
  'PROHIBITED_CONTENT',
  'BLOCKLIST',
  'SPII',
  'RECITATION',
  'ESCALATION',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'IMAGE_RECITATION',
  'IMAGE_OTHER',
  'OTHER',
]) {
  Deno.test(`generateMarketingImage: a Gemini ${finishReason} stop never reaches OpenAI`, () =>
    withEnv(BOTH_KEYS, async () => {
      const urls: string[] = [];
      globalThis.fetch = ((url: string) => {
        urls.push(String(url));
        return Promise.resolve(
          jsonResponse({ candidates: [{ finishReason, content: { parts: [] } }] })
        );
      }) as typeof fetch;

      try {
        await assertRejects(
          () =>
            generateMarketingImage({
              ...IMAGE_INPUT,
              references: [{ mimeType: 'image/png', data: toBase64(PNG_BYTES) }],
            }),
          GenerationSafetyError
        );
        assertEquals(urls.length, 1);
        assert(urls[0].includes('generativelanguage'));
      } finally {
        restoreFetch();
      }
    })
  );
}

Deno.test('generateMarketingImage: no image part -> GenerationProviderError', () =>
  withEnv({ GEMINI_API_KEY: 'test-key', GEMINI_API_KEYS: undefined }, async () => {
    globalThis.fetch = (() =>
      Promise.resolve(
        jsonResponse({
          candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'oops' }] } }],
        })
      )) as typeof fetch;

    try {
      await assertRejects(
        () =>
          generateMarketingImage({
            config: CONFIG,
            prompt: 'anything',
            aspectRatio: '1:1',
            imageSize: '1K',
            references: [],
          }),
        GenerationProviderError
      );
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: rotates to the next key on a 5xx, succeeds on the second', () =>
  withEnv({ GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'key-a,key-b' }, async () => {
    const seenUrls: string[] = [];
    let call = 0;
    globalThis.fetch = ((url: string) => {
      seenUrls.push(String(url));
      call += 1;
      // Both keys fail once, then the first one works.
      if (call <= 2)
        return Promise.resolve(jsonResponse({ error: { message: 'overloaded' } }, 503));
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;

    try {
      const result = await generateMarketingImage({
        config: CONFIG,
        prompt: 'anything',
        aspectRatio: '1:1',
        imageSize: '1K',
        references: [],
      });
      assertEquals(result.mimeType, 'image/png');
      assertEquals(call, 3);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test(
  'generateMarketingImage: no configured keys -> GenerationProviderError before any fetch',
  () =>
    withEnv({ GEMINI_API_KEY: undefined, GEMINI_API_KEYS: undefined }, async () => {
      let called = false;
      globalThis.fetch = (() => {
        called = true;
        return Promise.resolve(jsonResponse({}));
      }) as typeof fetch;

      try {
        await assertRejects(
          () =>
            generateMarketingImage({
              config: CONFIG,
              prompt: 'anything',
              aspectRatio: '1:1',
              imageSize: '1K',
              references: [],
            }),
          GenerationProviderError
        );
        assertEquals(called, false);
      } finally {
        restoreFetch();
      }
    })
);

const OPENAI_IMAGE_BODY = {
  data: [{ b64_json: PNG_BASE64 }],
  usage: {
    input_tokens: 1000,
    output_tokens: 2000,
    input_tokens_details: { image_tokens: 400, text_tokens: 600 },
  },
};

/** A standard 1K image without photos whose answer does not say what it used. */
const UNREPORTED_1K_USD = 0.075205;

const BOTH_KEYS = { GEMINI_API_KEY: 'paid-key', GEMINI_API_KEYS: undefined, OPENAI_API_KEY: 'oa' };
const OPENAI_ONLY = {
  OPENAI_API_KEY: 'oa',
  GEMINI_API_KEY: undefined,
  GEMINI_API_KEYS: undefined,
};

Deno.test('generateMarketingImage: Gemini 503 fails over to OpenAI generations', () =>
  withEnv(BOTH_KEYS, async () => {
    const seen: Array<{ url: string; body: unknown }> = [];
    globalThis.fetch = ((url: string, init?: RequestInit) => {
      seen.push({ url: String(url), body: init?.body });
      if (String(url).includes('generativelanguage')) {
        return Promise.resolve(jsonResponse({ error: { message: 'overloaded' } }, 503));
      }
      return Promise.resolve(jsonResponse(OPENAI_IMAGE_BODY));
    }) as typeof fetch;

    try {
      const result = await generateMarketingImage({
        config: CONFIG,
        prompt: 'a bright living room',
        aspectRatio: '1:1',
        imageSize: '1K',
        references: [],
      });
      assertEquals(seen.filter((call) => call.url.includes('generativelanguage')).length, 1);
      const openAiCall = seen.at(-1)!;
      assertEquals(openAiCall.url, 'https://api.openai.com/v1/images/generations');
      const sent = JSON.parse(String(openAiCall.body));
      assertEquals(sent.model, 'gpt-image-2.6-flare');
      assertEquals(sent.quality, 'medium');
      assertEquals(sent.size, '1024x1024');
      assertEquals(result.provider, 'openai');
      assertEquals(result.model, 'gpt-image-2.6-flare');
      // 600 text * $5 + 400 image * $8 + 2000 output * $30, per 1M tokens.
      assertEquals(result.estimatedCostUsd, 0.0662);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: reference images go to OpenAI edits as multipart', () =>
  withEnv(
    { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: undefined, OPENAI_API_KEY: 'oa' },
    async () => {
      let url = '';
      let body: unknown;
      globalThis.fetch = ((u: string, init?: RequestInit) => {
        url = String(u);
        body = init?.body;
        return Promise.resolve(jsonResponse(OPENAI_IMAGE_BODY));
      }) as typeof fetch;

      try {
        await generateMarketingImage({
          config: CONFIG,
          prompt: 'restyle this room',
          aspectRatio: '1:1',
          imageSize: '1K',
          references: [{ mimeType: 'image/png', data: toBase64(PNG_BYTES) }],
        });
        assertEquals(url, 'https://api.openai.com/v1/images/edits');
        const form = body as FormData;
        assertEquals(form.get('model'), 'gpt-image-2.6-flare');
        assertEquals(form.getAll('image[]').length, 1);
        assertEquals((form.get('image[]') as File).name, 'reference-0.png');
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: an OpenAI safety rejection ends the call', () =>
  withEnv(
    { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: undefined, OPENAI_API_KEY: 'oa' },
    async () => {
      const urls: string[] = [];
      globalThis.fetch = ((u: string) => {
        urls.push(String(u));
        return Promise.resolve(
          jsonResponse(
            { error: { message: 'Your request was rejected by the safety system.' } },
            400
          )
        );
      }) as typeof fetch;

      try {
        await assertRejects(
          () =>
            generateMarketingImage({
              config: CONFIG,
              prompt: 'anything',
              aspectRatio: '1:1',
              imageSize: '1K',
              references: [],
            }),
          GenerationSafetyError
        );
        assertEquals(urls, ['https://api.openai.com/v1/images/generations']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: an OpenAI moderation_blocked code alone ends the call', () =>
  withEnv(BOTH_KEYS, async () => {
    const urls: string[] = [];
    globalThis.fetch = ((u: string) => {
      urls.push(String(u));
      if (String(u).includes('generativelanguage')) {
        return Promise.resolve(jsonResponse({ error: { message: 'overloaded' } }, 503));
      }
      return Promise.resolve(
        jsonResponse({ error: { code: 'moderation_blocked', message: 'Request blocked.' } }, 400)
      );
    }) as typeof fetch;

    try {
      await assertRejects(
        () =>
          generateMarketingImage({
            config: CONFIG,
            prompt: 'anything',
            aspectRatio: '1:1',
            imageSize: '1K',
            references: [],
          }),
        GenerationSafetyError
      );
      assertEquals(urls.at(-1), 'https://api.openai.com/v1/images/generations');
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('imageCreditCapUsd: a fallback image costs the host at most the shown estimate', () => {
  assertEquals(imageCreditCapUsd('gemini', 'premium', '4K'), undefined);
  assertEquals(imageCreditCapUsd('openai', 'premium', '4K'), estimateImageCostUsd('premium', '4K'));
  assertEquals(imageCreditCapUsd('openai', 'draft', '1K'), estimateImageCostUsd('draft', '1K'));
  // The 2K estimate is the 4K price, so Gemini's own 2K price is the lower one.
  assertEquals(imageCreditCapUsd('openai', 'standard', '2K'), 0.101);
  assertEquals(imageCreditCapUsd('openai', 'premium', '2K'), 0.134);
  assertEquals(imageCreditCapUsd('openai', 'unknown', '1K'), undefined);
});

Deno.test('generateMarketingImage: a Gemini safety block does not try OpenAI', () =>
  withEnv(BOTH_KEYS, async () => {
    let calls = 0;
    globalThis.fetch = (() => {
      calls += 1;
      return Promise.resolve(jsonResponse({ promptFeedback: { blockReason: 'SAFETY' } }));
    }) as typeof fetch;

    try {
      await assertRejects(
        () =>
          generateMarketingImage({
            config: CONFIG,
            prompt: 'anything',
            aspectRatio: '1:1',
            imageSize: '1K',
            references: [],
          }),
        GenerationSafetyError
      );
      assertEquals(calls, 1);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: OpenAI is asked after both kinds of Gemini key', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid-key', GEMINI_API_KEYS: 'free-key', OPENAI_API_KEY: 'oa' },
    async () => {
      const keys: string[] = [];
      globalThis.fetch = ((url: string, init?: RequestInit) => {
        keys.push(new Headers(init?.headers).get('x-goog-api-key') ?? 'openai');
        return Promise.resolve(
          url.includes('openai')
            ? jsonResponse(OPENAI_IMAGE_BODY)
            : jsonResponse({ error: { message: 'overloaded' } }, 503)
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
        assertEquals(keys, ['paid-key', 'free-key', 'openai']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test(
  'generateMarketingImage: the paid key goes straight to the free pool without OpenAI',
  () =>
    withEnv({ GEMINI_API_KEY: 'paid-key', GEMINI_API_KEYS: 'free-key' }, async () => {
      const keys: string[] = [];
      globalThis.fetch = ((_u: string, init?: RequestInit) => {
        const key = new Headers(init?.headers).get('x-goog-api-key') ?? '';
        keys.push(key);
        return Promise.resolve(
          key === 'paid-key'
            ? jsonResponse({ error: { message: 'overloaded' } }, 503)
            : jsonResponse(imageResponseBody())
        );
      }) as typeof fetch;

      try {
        const result = await generateMarketingImage({
          config: CONFIG,
          prompt: 'anything',
          aspectRatio: '1:1',
          imageSize: '1K',
          references: [],
        });
        assertEquals(result.provider, 'gemini');
        assertEquals(keys, ['paid-key', 'free-key']);
      } finally {
        restoreFetch();
      }
    })
);

for (const mimeType of ['image/heic', 'image/heif']) {
  Deno.test(`generateMarketingImage: a reference in ${mimeType} skips OpenAI`, () =>
    withEnv(BOTH_KEYS, async () => {
      const urls: string[] = [];
      globalThis.fetch = ((u: string) => {
        urls.push(String(u));
        return Promise.resolve(jsonResponse({ error: { message: 'overloaded' } }, 503));
      }) as typeof fetch;

      try {
        await assertRejects(
          () =>
            generateMarketingImage({
              config: CONFIG,
              prompt: 'anything',
              aspectRatio: '1:1',
              imageSize: '1K',
              references: [{ mimeType, data: toBase64(PNG_BYTES) }],
            }),
          GenerationProviderError
        );
        assert(urls.length > 0);
        assert(urls.every((u) => !u.includes('openai')));
      } finally {
        restoreFetch();
      }
    })
  );
}

for (const [name, reference] of [
  ['a GIF', { mimeType: 'image/gif', data: 'R0lG' }],
  ['more than 30 MB of photos', { mimeType: 'image/png', data: 'A'.repeat(41 * 1024 * 1024) }],
] as const) {
  Deno.test(`generateMarketingImage: ${name} never goes to OpenAI`, async () => {
    const photos = { ...IMAGE_INPUT, references: [reference] };
    const hosts: string[] = [];
    globalThis.fetch = ((url: string) => {
      hosts.push(new URL(url).host);
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;
    try {
      await withEnv(FREE_AND_OPENAI, async () => {
        assertEquals((await generateMarketingImage(photos)).provider, 'gemini');
      });
      await withEnv(OPENAI_ONLY, async () => {
        const err = await assertRejects(
          () => generateMarketingImage(photos),
          GenerationProviderError
        );
        assertEquals(toHostFacingError(err.message), err.message);
        assertEquals(err.message.startsWith('These photos cannot'), true);
      });
      assertEquals(hosts, ['generativelanguage.googleapis.com']);
    } finally {
      restoreFetch();
    }
  });
}

for (const [name, change, onlyOpenAi] of [
  ['a 4K picture', { imageSize: '4K' }, 'This size is not available right now.'],
  ['a prompt Gemini refused to improve', { refusedBy: 'gemini' }, 'That prompt was blocked.'],
] as const) {
  Deno.test(`generateMarketingImage: ${name} stays on Gemini`, async () => {
    const input = { ...IMAGE_INPUT, ...change };
    const hosts = new Set<string>();
    globalThis.fetch = ((url: string) => {
      hosts.add(new URL(url).host);
      return Promise.resolve(jsonResponse({ error: { message: 'overloaded' } }, 503));
    }) as typeof fetch;
    try {
      await withEnv(BOTH_KEYS, async () => {
        await assertRejects(() => generateMarketingImage(input), GenerationProviderError);
      });
      assertEquals([...hosts], ['generativelanguage.googleapis.com']);
      await withEnv(OPENAI_ONLY, async () => {
        const err = await assertRejects(() => generateMarketingImage(input), Error);
        assertEquals(err.message.startsWith(onlyOpenAi), true, err.message);
      });
      assertEquals(hosts.size, 1);
    } finally {
      restoreFetch();
    }
  });
}

for (const refusedBy of ['openai', 'anthropic'] as const) {
  Deno.test(`generateMarketingImage: a prompt ${refusedBy} refused to improve goes nowhere`, () =>
    withEnv(BOTH_KEYS, async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(jsonResponse(imageResponseBody()));
      }) as typeof fetch;
      try {
        await assertRejects(
          () => generateMarketingImage({ ...IMAGE_INPUT, refusedBy }),
          GenerationSafetyError
        );
        assertEquals(calls, 0);
      } finally {
        restoreFetch();
      }
    })
  );
}

Deno.test('openAiImageSize: keeps the ratio inside the OpenAI size limits', () => {
  for (const [ratio, size, expected] of [
    ['1:1', '1K', '1024x1024'],
    ['1:1', '512px', '816x816'],
    ['9:16', '512px', '608x1088'],
    ['9:16', '1K', '768x1376'],
    ['16:9', '2K', '2736x1536'],
  ] as const) {
    const got = openAiImageSize(ratio, size);
    assertEquals(got, expected, `${ratio} ${size}`);
    const [w, h] = got.split('x').map(Number);
    assertEquals((w % 16) + (h % 16), 0);
    if (w * h < 655_360 || w * h > 8_294_400 || Math.max(w, h) > 3840) {
      throw new Error(`${got} is outside the limits`);
    }
  }
});

Deno.test('isDegenerateGeneratedImage: rejects a too-small payload', async () => {
  const result = await isDegenerateGeneratedImage({
    bytes: new Uint8Array(10),
    dimensions: { width: 1024, height: 1024 },
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, true);
});

Deno.test('isDegenerateGeneratedImage: rejects unreadable dimensions', async () => {
  const result = await isDegenerateGeneratedImage({
    bytes: new Uint8Array(4096),
    dimensions: null,
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, true);
});

Deno.test('isDegenerateGeneratedImage: rejects a wildly wrong aspect ratio', async () => {
  const result = await isDegenerateGeneratedImage({
    bytes: new Uint8Array(4096),
    dimensions: { width: 2000, height: 200 }, // 10:1, requested 1:1
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, true);
});

Deno.test('isDegenerateGeneratedImage: accepts a close-enough aspect ratio', async () => {
  // All-zero bytes are not a valid PNG, so the pixel sampler reports unsupported and
  // only the header-level checks (size, dimensions, aspect ratio) apply here.
  const result = await isDegenerateGeneratedImage({
    bytes: new Uint8Array(4096),
    dimensions: { width: 1024, height: 1000 }, // ~1.024:1, requested 1:1 — within tolerance
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, false);
});

Deno.test(
  'isDegenerateGeneratedImage: non-numeric aspect ratio string is not checked (skips the ratio test)',
  async () => {
    const result = await isDegenerateGeneratedImage({
      bytes: new Uint8Array(4096),
      dimensions: { width: 500, height: 500 },
      requestedAspectRatio: 'not-a-ratio',
    });
    assertEquals(result.degenerate, false);
  }
);

Deno.test('isDegenerateGeneratedImage: rejects a real PNG that is blank/near-uniform', async () => {
  // A minimal valid PNG whose only pixel is solid black — exercises the pixel-level
  // layer end to end (not just the header checks the other tests cover).
  const solidBlackPng = await buildSolidColorPng(64, 64, [0, 0, 0]);
  const result = await isDegenerateGeneratedImage({
    bytes: solidBlackPng,
    dimensions: { width: 64, height: 64 },
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, true);
});

Deno.test('isDegenerateGeneratedImage: accepts a real PNG with genuine variance', async () => {
  const variedPng = await buildSolidColorPng(64, 64, [0, 0, 0], true);
  const result = await isDegenerateGeneratedImage({
    bytes: variedPng,
    dimensions: { width: 64, height: 64 },
    requestedAspectRatio: '1:1',
  });
  assertEquals(result.degenerate, false);
});

const IMAGE_INPUT = {
  config: CONFIG,
  prompt: 'a bright living room',
  aspectRatio: '1:1',
  imageSize: '1K',
  references: [],
};

const FREE_AND_OPENAI = {
  GEMINI_API_KEY: undefined,
  GEMINI_API_KEYS: 'free-key',
  OPENAI_API_KEY: 'oa',
};

Deno.test("generateMarketingImage: Small goes to Gemini under Google's name for it", () =>
  withEnv({ GEMINI_API_KEY: 'k', GEMINI_API_KEYS: undefined }, async () => {
    const sizes: string[] = [];
    globalThis.fetch = ((_url: string, init: RequestInit) => {
      sizes.push(JSON.parse(String(init.body)).generationConfig.imageConfig.imageSize);
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;
    try {
      for (const tier of ['standard', 'premium'] as const) {
        for (const imageSize of ['512px', '2K']) {
          const config = getMarketingImageModel(tier);
          await generateMarketingImage({ ...IMAGE_INPUT, config, imageSize });
        }
      }
      assertEquals(sizes, ['512', '2K', '1K', '2K']);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: OpenAI at its budget cap is skipped', () =>
  withEnv({ ...FREE_AND_OPENAI, AI_BUDGET_USD_OPENAI: '10' }, async () => {
    const urls: string[] = [];
    globalThis.fetch = ((url: string) => {
      urls.push(String(url));
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;
    resetProviderBudgetForTests();
    setProviderSpendReaderForTests(() => Promise.resolve(10));

    try {
      const result = await generateMarketingImage(IMAGE_INPUT);
      assertEquals(result.provider, 'gemini');
      Deno.env.delete('GEMINI_API_KEYS');
      await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationProviderError);
      assertEquals(urls.length, 1);
      assert(urls[0].includes('generativelanguage'));
    } finally {
      resetProviderBudgetForTests();
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: OpenAI spend is counted even when no image comes back', () =>
  withEnv(
    {
      ...OPENAI_ONLY,
      SUPABASE_URL: 'https://db.test',
      SUPABASE_SERVICE_ROLE_KEY: 'test',
    },
    async () => {
      const spend: unknown[] = [];
      let answer: unknown;
      globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
        const url = String(input);
        if (url.includes('/rpc/increment_ai_provider_usage_daily')) {
          const { p_provider, p_cost_usd } = JSON.parse(String(init?.body));
          spend.push([p_provider, p_cost_usd]);
          return Promise.resolve(jsonResponse(null));
        }
        return Promise.resolve(jsonResponse(answer));
      }) as typeof fetch;

      try {
        for (answer of [{ ...OPENAI_IMAGE_BODY, data: [] }, { data: [], usage: {} }, {}, null]) {
          await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationProviderError);
        }
        // An answer that does not say what it used counts at a high estimate.
        const estimate = ['openai', UNREPORTED_1K_USD];
        assertEquals(spend, [['openai', 0.0662], estimate, estimate, estimate]);
      } finally {
        restoreFetch();
      }
    }
  )
);

for (const name of [
  'timed out',
  'lost its connection',
  'met a 504',
  'met a proxy 503',
  'met a 500 with a message',
  'never went out',
]) {
  Deno.test(`generateMarketingImage: an OpenAI call that ${name} is counted once at most`, () =>
    withEnv(
      {
        ...OPENAI_ONLY,
        OPENAI_API_KEY: 'oa-1',
        SUPABASE_URL: 'https://db.test',
        SUPABASE_SERVICE_ROLE_KEY: 'test',
      },
      async () => {
        const realTimeout = AbortSignal.timeout;
        const timer = new AbortController();
        AbortSignal.timeout = () => timer.signal;
        let calls = 0;
        const spend: unknown[] = [];
        globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
          const url = String(input);
          if (url.includes('/rpc/increment_ai_provider_usage_daily')) {
            spend.push(JSON.parse(String(init?.body)).p_cost_usd);
            return Promise.resolve(jsonResponse(null));
          }
          if (!url.includes('api.openai.com')) return Promise.resolve(jsonResponse([]));
          calls += 1;
          if (name === 'met a 504') return Promise.resolve(jsonResponse({}, 504));
          if (name === 'met a 500 with a message') {
            return Promise.resolve(jsonResponse({ error: { message: 'Overloaded.' } }, 500));
          }
          if (name === 'met a proxy 503') {
            return Promise.resolve(new Response('<html>', { status: 503 }));
          }
          if (name === 'timed out') timer.abort();
          return Promise.reject(new TypeError('no answer'));
        }) as typeof fetch;
        try {
          const late = name === 'never went out';
          const startedAt = late ? Date.now() - 600_000 : Date.now();
          await assertRejects(
            () => generateMarketingImage({ ...IMAGE_INPUT, startedAt }),
            GenerationProviderError
          );
          assertEquals([calls, spend], late ? [0, []] : [1, [UNREPORTED_1K_USD]]);
        } finally {
          AbortSignal.timeout = realTimeout;
          restoreFetch();
        }
      }
    )
  );
}

for (const [name, base64] of [
  ['malformed base64', 'not*base64'],
  ['a blank image', toBase64(await buildSolidColorPng(1024, 1024, [0, 0, 0]))],
]) {
  Deno.test(`generateMarketingImage: ${name} from Gemini goes on to OpenAI`, () =>
    withEnv(BOTH_KEYS, async () => {
      globalThis.fetch = ((url: string) =>
        Promise.resolve(
          jsonResponse(
            String(url).includes('openai') ? OPENAI_IMAGE_BODY : imageResponseBody(base64)
          )
        )) as typeof fetch;

      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
      } finally {
        restoreFetch();
      }
    })
  );
}

const NO_IMAGE_ANSWERS = [
  null,
  [],
  { candidates: 'x' },
  { candidates: [{ content: { parts: [null] } }] },
  { candidates: [{ finishReason: 'NO_IMAGE' }] },
  // How Gemini turns a request down in words.
  { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: "I can't make that." }] } }] },
  { data: 'x' },
  { data: [null] },
];

for (const answer of NO_IMAGE_ANSWERS) {
  Deno.test(`generateMarketingImage: ${JSON.stringify(answer)} ends the call`, async () => {
    for (const env of [{ ...BOTH_KEYS, GEMINI_API_KEYS: 'free-key' }, OPENAI_ONLY]) {
      await withEnv(env, async () => {
        let calls = 0;
        globalThis.fetch = (() => {
          calls += 1;
          return Promise.resolve(jsonResponse(answer));
        }) as typeof fetch;
        try {
          await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationProviderError);
          assertEquals(calls, 1);
        } finally {
          restoreFetch();
        }
      });
    }
  });
}

Deno.test('generateMarketingImage: a blank image from one free key asks the next one', () =>
  withEnv(TWO_FREE_KEYS, async () => {
    const blank = toBase64(await buildSolidColorPng(1024, 1024, [0, 0, 0]));
    const keys: string[] = [];
    let good = 'f2';
    let busy = '';
    globalThis.fetch = ((_url: string, init?: RequestInit) => {
      const key = new Headers(init?.headers).get('x-goog-api-key') ?? 'openai';
      keys.push(key);
      if (key === 'openai') return Promise.resolve(jsonResponse(OPENAI_IMAGE_BODY));
      if (key === busy) return Promise.resolve(jsonResponse({ error: { message: 'busy' } }, 503));
      return Promise.resolve(jsonResponse(imageResponseBody(key === good ? undefined : blank)));
    }) as typeof fetch;
    try {
      resetKeyRotationForTests();
      assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'gemini');
      assertEquals(keys.splice(0), ['f1', 'f2']);
      good = '';
      busy = 'f1';
      resetKeyRotationForTests();
      assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
      assertEquals(keys, ['f1', 'f2', 'openai']);
    } finally {
      restoreFetch();
    }
  })
);

const TWO_FREE_KEYS = { ...BOTH_KEYS, GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'f1,f2' };
const FREE_ONLY = { ...TWO_FREE_KEYS, OPENAI_API_KEY: undefined };

for (const [vendor, env, status, error] of [
  ['Gemini', BOTH_KEYS, 400, { message: "It violates Google's Responsible AI practices." }],
  ['Gemini', BOTH_KEYS, 400, { message: 'The input image was flagged as prohibited content.' }],
  ['Gemini', BOTH_KEYS, 403, { message: 'This prompt was rejected by our moderation system.' }],
  ['Gemini', BOTH_KEYS, 503, { message: 'Rejected by our content policy.' }],
  ['OpenAI', OPENAI_ONLY, 429, { message: 'This prompt violates our usage policies.' }],
  ['Gemini, two keys,', FREE_ONLY, 403, { message: 'Blocked for safety reasons.' }],
  ['OpenAI', OPENAI_ONLY, 400, { code: 'content_policy_violation', message: 'Rejected.' }],
  ['OpenAI', OPENAI_ONLY, 400, { message: 'This request goes against our usage policies.' }],
  ['OpenAI', OPENAI_ONLY, 403, { message: 'This request goes against our usage policies.' }],
  ['OpenAI', OPENAI_ONLY, 500, { code: 'moderation_blocked', message: 'Rejected.' }],
  ['OpenAI', OPENAI_ONLY, 500, { code: 'moderation_blocked', message: '' }],
  ['Gemini', BOTH_KEYS, 400, { message: 'Request contains an invalid argument.' }],
  ['Gemini, two keys,', FREE_ONLY, 403, { message: 'Request blocked.' }],
] as const) {
  Deno.test(`generateMarketingImage: a ${vendor} ${status} "${error.message}" ends the call`, () =>
    withEnv(env, async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(jsonResponse({ error }, status));
      }) as typeof fetch;

      try {
        await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationSafetyError);
        assertEquals(calls, 1);
      } finally {
        restoreFetch();
      }
    })
  );
}

Deno.test('generateMarketingImage: a rejected key still moves to the next provider', () =>
  withEnv(BOTH_KEYS, async () => {
    globalThis.fetch = ((url: string) =>
      Promise.resolve(
        String(url).includes('openai')
          ? jsonResponse(OPENAI_IMAGE_BODY)
          : jsonResponse({ error: { message: 'The caller does not have permission' } }, 403)
      )) as typeof fetch;
    try {
      assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
    } finally {
      restoreFetch();
    }
  })
);

for (const [name, text, status, next] of [
  ['a 403 that breaks off', null, 403, false],
  ['a 503 that breaks off', null, 503, true],
  ['a 403 that is not JSON', '<html>', 403, false],
  ['a 400 with no message', '{"error":{}}', 400, false],
  ['a 400 with only a general code', '{"error":{"code":"bad"}}', 400, false],
  ['a 401 with only a key code', '{"error":{"code":"invalid_api_key"}}', 401, true],
  ['a 401 that is null', 'null', 401, false],
  [
    'a region problem',
    '{"error":{"message":"User location is not supported for the API use."}}',
    400,
    true,
  ],
  [
    'a key that may not use this API',
    '{"error":{"message":"Requests to this API generativelanguage.googleapis.com are blocked."}}',
    403,
    true,
  ],
  ['a 503 that is null', 'null', 503, true],
  [
    'a 403 that only says permission denied',
    '{"error":{"status":"PERMISSION_DENIED","message":"This request is not allowed."}}',
    403,
    false,
  ],
] as const) {
  Deno.test(`generateMarketingImage: ${name} ${next ? 'goes on' : 'never goes'} to OpenAI`, () =>
    withEnv(BOTH_KEYS, async () => {
      const hosts: string[] = [];
      globalThis.fetch = ((url: string) => {
        hosts.push(new URL(url).host);
        if (url.includes('openai')) return Promise.resolve(jsonResponse(OPENAI_IMAGE_BODY));
        const body =
          text ??
          new ReadableStream({ pull: (controller) => controller.error(new TypeError('reset')) });
        return Promise.resolve(new Response(body, { status }));
      }) as typeof fetch;
      try {
        if (next) assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
        else await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationSafetyError);
        assertEquals(hosts.includes('api.openai.com'), next);
      } finally {
        restoreFetch();
      }
    })
  );
}

Deno.test('generateMarketingImage: a lost Gemini answer stays with the Gemini keys', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      for (const works of [true, false]) {
        const used: string[] = [];
        globalThis.fetch = ((_url: string, init: RequestInit) => {
          used.push(new Headers(init.headers).get('x-goog-api-key') ?? 'openai');
          if (used.length > 1) {
            return Promise.resolve(
              works ? jsonResponse(imageResponseBody()) : jsonResponse({}, 503)
            );
          }
          const body = new ReadableStream({ pull: (c) => c.error(new TypeError('reset')) });
          return Promise.resolve(new Response(body, { status: 200 }));
        }) as typeof fetch;
        try {
          const image = generateMarketingImage(IMAGE_INPUT);
          if (works) assertEquals((await image).provider, 'gemini');
          else await assertRejects(() => image, GenerationProviderError);
          assertEquals(used, works ? ['paid', 'free1'] : ['paid', 'free1', 'free1']);
        } finally {
          restoreFetch();
        }
      }
    }
  )
);

Deno.test('generateMarketingImage: a bad picture after a lost answer never goes to OpenAI', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        used.push(new Headers(init.headers).get('x-goog-api-key') ?? 'openai');
        const body = new ReadableStream({ pull: (c) => c.error(new TypeError('reset')) });
        return Promise.resolve(
          used.length === 1
            ? new Response(body, { status: 200 })
            : jsonResponse(imageResponseBody('not*base64'))
        );
      }) as typeof fetch;
      try {
        await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationOutputError);
        assertEquals(used, ['paid', 'free1']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: a key in both lists is asked once', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'paid,free1', OPENAI_API_KEY: undefined },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        used.push(new Headers(init.headers).get('x-goog-api-key') ?? '');
        const body = new ReadableStream({ pull: (c) => c.error(new TypeError('reset')) });
        return Promise.resolve(
          used.length === 1
            ? new Response(body, { status: 200 })
            : jsonResponse(imageResponseBody())
        );
      }) as typeof fetch;
      try {
        await generateMarketingImage(IMAGE_INPUT);
        assertEquals(used, ['paid', 'free1']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: free keys end when no time is left', () =>
  withEnv(FREE_ONLY, async () => {
    globalThis.fetch = (() => Promise.reject(new Error('asked too late'))) as typeof fetch;
    try {
      await assertRejects(
        () => generateMarketingImage({ ...IMAGE_INPUT, startedAt: Date.now() - 600_000 }),
        GenerationProviderError,
        'Image generation timed out'
      );
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: a key in both lists keeps the retry of the last step', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'paid', OPENAI_API_KEY: undefined },
    async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        return Promise.resolve(
          calls === 1
            ? jsonResponse({ error: { message: 'overloaded' } }, 503)
            : jsonResponse(imageResponseBody())
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'gemini');
        assertEquals(calls, 2);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: photo input without a split counts at the photo price', () =>
  withEnv(OPENAI_ONLY, async () => {
    globalThis.fetch = (() =>
      Promise.resolve(
        jsonResponse({ ...OPENAI_IMAGE_BODY, usage: { input_tokens: 1000, output_tokens: 2000 } })
      )) as typeof fetch;
    try {
      const reference = { mimeType: 'image/png', data: toBase64(PNG_BYTES) };
      const withPhoto = await generateMarketingImage({ ...IMAGE_INPUT, references: [reference] });
      const withoutPhoto = await generateMarketingImage(IMAGE_INPUT);
      assert(withPhoto.estimatedCostUsd > withoutPhoto.estimatedCostUsd);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test("generateMarketingImage: Google's own time limit leads to OpenAI next", () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        used.push(new Headers(init.headers).get('x-goog-api-key') ?? 'openai');
        return Promise.resolve(
          used.length === 1
            ? jsonResponse({ error: { message: 'Deadline expired.' } }, 504)
            : jsonResponse(OPENAI_IMAGE_BODY)
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
        assertEquals(used, ['paid', 'openai']);
      } finally {
        restoreFetch();
      }
    }
  )
);

const lostAnswer = () =>
  new Response(new ReadableStream({ pull: (c) => c.error(new TypeError('reset')) }));

Deno.test('generateMarketingImage: a lost answer from one free key leads to the next', () =>
  withEnv(FREE_ONLY, async () => {
    const used: string[] = [];
    globalThis.fetch = ((_url: string, init: RequestInit) => {
      used.push(new Headers(init.headers).get('x-goog-api-key') ?? '');
      return Promise.resolve(used.length === 1 ? lostAnswer() : jsonResponse(imageResponseBody()));
    }) as typeof fetch;
    try {
      await generateMarketingImage(IMAGE_INPUT);
      assertEquals([used.length, new Set(used).size], [2, 2]);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: a lost OpenAI answer does not go back to Gemini', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((url: string) => {
        used.push(url.includes('openai') ? 'openai' : 'gemini');
        const slow = jsonResponse({ error: { message: 'Deadline expired.' } }, 504);
        return Promise.resolve(used.length === 1 ? slow : lostAnswer());
      }) as typeof fetch;
      try {
        await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationProviderError);
        assertEquals(used, ['gemini', 'openai']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: a limited account leads to the next Gemini key', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        used.push(new Headers(init.headers).get('x-goog-api-key') ?? 'openai');
        const limited = { candidates: [{ finishReason: 'PUP_LIMITED_DISABLED' }] };
        return Promise.resolve(jsonResponse(used.length === 1 ? limited : imageResponseBody()));
      }) as typeof fetch;
      try {
        await generateMarketingImage(IMAGE_INPUT);
        assertEquals(used, ['paid', 'free1']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: Gemini is asked first after a slow start', () =>
  withEnv(BOTH_KEYS, async () => {
    const used: string[] = [];
    globalThis.fetch = ((url: string) => {
      used.push(url.includes('openai') ? 'openai' : 'gemini');
      return Promise.resolve(jsonResponse(imageResponseBody()));
    }) as typeof fetch;
    try {
      await generateMarketingImage({ ...IMAGE_INPUT, startedAt: Date.now() - 80_000 });
      assertEquals(used, ['gemini']);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test('generateMarketingImage: a lost answer is not paid for twice', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: undefined, OPENAI_API_KEY: undefined },
    async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls += 1;
        const body = new ReadableStream({ pull: (c) => c.error(new TypeError('reset')) });
        return Promise.resolve(new Response(body, { status: 200 }));
      }) as typeof fetch;
      try {
        await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationProviderError);
        assertEquals(calls, 1);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: OpenAI is asked twice when no free key is left', () =>
  withEnv(
    { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'free1', OPENAI_API_KEY: 'openai' },
    async () => {
      const realTimeout = AbortSignal.timeout;
      const timer = new AbortController();
      AbortSignal.timeout = () => timer.signal;
      const used: string[] = [];
      globalThis.fetch = ((url: string) => {
        used.push(url.includes('openai') ? 'openai' : 'gemini');
        if (used.length === 1) {
          timer.abort();
          AbortSignal.timeout = realTimeout;
          return Promise.reject(new DOMException('Signal timed out.', 'TimeoutError'));
        }
        return Promise.resolve(
          used.length === 2
            ? jsonResponse({ error: { message: 'Slow down.' } }, 429)
            : jsonResponse(OPENAI_IMAGE_BODY)
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'openai');
        assertEquals(used, ['gemini', 'openai', 'openai']);
      } finally {
        AbortSignal.timeout = realTimeout;
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: a region error on one free key asks the next one first', () =>
  withEnv(
    { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'free1,free2', OPENAI_API_KEY: 'openai' },
    async () => {
      resetKeyRotationForTests();
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        used.push(new Headers(init.headers).get('x-goog-api-key') ?? 'openai');
        const message = 'User location is not supported for the API use.';
        return Promise.resolve(
          used.length === 1
            ? jsonResponse({ error: { message } }, 400)
            : jsonResponse(imageResponseBody())
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'gemini');
        assertEquals(used, ['free1', 'free2']);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: a project Google limits asks the next free key', () =>
  withEnv(
    { GEMINI_API_KEY: undefined, GEMINI_API_KEYS: 'free1,free2', OPENAI_API_KEY: undefined },
    async () => {
      let calls = 0;
      globalThis.fetch = (() => {
        calls++;
        const error = {
          code: 403,
          message: 'Verify your project to go on.',
          details: [{ '@type': 'ErrorInfo', reason: 'FREE_TIER_VERIFICATION_REQUIRED' }],
        };
        return Promise.resolve(
          calls === 1 ? jsonResponse({ error }, 403) : jsonResponse(imageResponseBody())
        );
      }) as typeof fetch;
      try {
        assertEquals((await generateMarketingImage(IMAGE_INPUT)).provider, 'gemini');
        assertEquals(calls, 2);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: the free keys take turns when a paid key is asked first', () =>
  withEnv(
    { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'free1,free2', OPENAI_API_KEY: undefined },
    async () => {
      const used: string[] = [];
      globalThis.fetch = ((_url: string, init: RequestInit) => {
        const key = new Headers(init.headers).get('x-goog-api-key') ?? '';
        if (key === 'paid') return Promise.resolve(jsonResponse({}, 503));
        used.push(key);
        return Promise.resolve(jsonResponse(imageResponseBody()));
      }) as typeof fetch;
      try {
        await generateMarketingImage(IMAGE_INPUT);
        await generateMarketingImage(IMAGE_INPUT);
        assertEquals(new Set(used).size, 2);
      } finally {
        restoreFetch();
      }
    }
  )
);

Deno.test('generateMarketingImage: an OpenAI image without usage counts at a high estimate', () =>
  withEnv(OPENAI_ONLY, async () => {
    try {
      for (const usage of [undefined, null, {}, { input_tokens: 50 }, { output_tokens: 50 }]) {
        globalThis.fetch = (() =>
          Promise.resolve(jsonResponse({ data: OPENAI_IMAGE_BODY.data, usage }))) as typeof fetch;
        const { estimatedCostUsd } = await generateMarketingImage(IMAGE_INPUT);
        assertEquals(estimatedCostUsd, UNREPORTED_1K_USD);
      }
    } finally {
      restoreFetch();
    }
  })
);

for (const [status, body, shown] of [
  [
    400,
    { error: { message: 'Billing hard limit has been reached.' } },
    HOST_FACING_GENERATION_FAILED,
  ],
  [
    403,
    { error: { message: 'Your organization must be verified.' } },
    HOST_FACING_GENERATION_FAILED,
  ],
  [502, '<html>', HOST_FACING_BUSY],
] as const) {
  Deno.test(`generateMarketingImage: a ${status} never shows the provider's words`, () =>
    withEnv(OPENAI_ONLY, async () => {
      globalThis.fetch = (() => Promise.resolve(jsonResponse(body, status))) as typeof fetch;
      try {
        const err = await assertRejects(
          () => generateMarketingImage(IMAGE_INPUT),
          GenerationProviderError
        );
        assertEquals(err.message, shown);
      } finally {
        restoreFetch();
      }
    })
  );
}

Deno.test('generateMarketingImage: a blank image from the last provider is an output error', () =>
  withEnv({ GEMINI_API_KEY: 'paid-key', GEMINI_API_KEYS: undefined }, async () => {
    const blank = toBase64(await buildSolidColorPng(1024, 1024, [0, 0, 0]));
    globalThis.fetch = (() =>
      Promise.resolve(jsonResponse(imageResponseBody(blank)))) as typeof fetch;

    try {
      await assertRejects(() => generateMarketingImage(IMAGE_INPUT), GenerationOutputError);
    } finally {
      restoreFetch();
    }
  })
);

Deno.test(
  'generateMarketingImage: a slow Gemini leaves the last provider enough time',
  async () => {
    const realNow = Date.now;
    const realTimeout = AbortSignal.timeout;
    let now = realNow();
    let allowed = 0;
    let timer = new AbortController();
    Date.now = () => now;
    AbortSignal.timeout = (ms) => {
      allowed = ms;
      timer = new AbortController();
      return timer.signal;
    };
    let steps: Array<[string, number]> = [];
    let answering = '';
    globalThis.fetch = ((_url: string, init?: RequestInit) => {
      const key = new Headers(init?.headers).get('x-goog-api-key') ?? 'openai';
      steps.push([key, allowed]);
      if (key === answering) {
        return Promise.resolve(
          jsonResponse(key === 'openai' ? OPENAI_IMAGE_BODY : imageResponseBody())
        );
      }
      if (key === 'openai')
        return Promise.resolve(jsonResponse({ error: { message: 'busy' } }, 503));
      now += allowed;
      timer.abort();
      return Promise.reject(new DOMException('Signal timed out.', 'TimeoutError'));
    }) as typeof fetch;

    const all = { GEMINI_API_KEY: 'paid', GEMINI_API_KEYS: 'f1,f2', OPENAI_API_KEY: 'oa' };
    try {
      for (const [env, key, spentMs, expected] of [
        [
          all,
          'openai',
          0,
          [
            ['paid', 45_000],
            ['openai', 50_000],
          ],
        ],
        [
          all,
          'openai',
          60_000,
          [
            ['paid', 30_000],
            ['openai', 30_000],
          ],
        ],
        [
          { ...all, GEMINI_API_KEY: undefined },
          'openai',
          0,
          [
            ['f1', 45_000],
            ['openai', 50_000],
          ],
        ],
        [
          all,
          'f1',
          0,
          [
            ['paid', 45_000],
            ['openai', 50_000],
            ['f1', 45_000],
          ],
        ],
        [
          FREE_ONLY,
          'f2',
          0,
          [
            ['f1', 45_000],
            ['f2', 45_000],
          ],
        ],
        [
          { ...all, GEMINI_API_KEYS: 'f1', OPENAI_API_KEY: undefined },
          'f1',
          0,
          [
            ['paid', 45_000],
            ['f1', 45_000],
          ],
        ],
      ] as const) {
        resetKeyRotationForTests();
        steps = [];
        answering = key;
        await withEnv(env, async () => {
          await generateMarketingImage({ ...IMAGE_INPUT, startedAt: now - spentMs });
        });
        assertEquals(
          steps,
          expected.map(([name, ms]) => [name, ms])
        );
      }
    } finally {
      Date.now = realNow;
      AbortSignal.timeout = realTimeout;
      restoreFetch();
    }
  }
);
