import { assertEquals, assertRejects } from 'https://deno.land/std@0.224.0/assert/mod.ts';

import {
  CAPTION_MAX_WORDS,
  CAPTION_STEPS,
  captionCostUsd,
  normalizeWords,
  parseCaptionLanguage,
  readBoundedBody,
  sniffAudioMime,
  transcribeCaptions,
} from './marketingVideoCaptions.ts';
import {
  resetProviderBudgetForTests,
  setProviderSpendReaderForTests,
} from './ai/providerBudget.ts';
import { SpeechProviderError } from './ai/speechTransport.ts';

const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(16).fill(0)]);
const text = (value: string) => [...value].map((c) => c.charCodeAt(0));
const groqOnly = (provider: string) => (provider === 'groq' ? 'k' : undefined);

Deno.test('sniffAudioMime reads the file, not the name', () => {
  assertEquals(sniffAudioMime(bytes(0, 0, 0, 32, ...text('ftypM4A '))), 'audio/mp4');
  assertEquals(sniffAudioMime(bytes(0x1a, 0x45, 0xdf, 0xa3)), 'audio/webm');
  assertEquals(sniffAudioMime(bytes(...text('OggS'))), 'audio/ogg');
  assertEquals(sniffAudioMime(bytes(...text('RIFF'), 0, 0, 0, 0, ...text('WAVE'))), 'audio/wav');
  assertEquals(sniffAudioMime(bytes(...text('ID3'))), 'audio/mpeg');
  assertEquals(sniffAudioMime(bytes(0xff, 0xfb)), 'audio/mpeg');
  assertEquals(sniffAudioMime(bytes(...text('<html>'))), null);
  assertEquals(sniffAudioMime(new Uint8Array(4)), null);
});

Deno.test('parseCaptionLanguage only accepts what the editor offers', () => {
  assertEquals(parseCaptionLanguage('en'), 'en');
  assertEquals(parseCaptionLanguage('tl'), 'tl');
  assertEquals(parseCaptionLanguage('fr'), 'auto');
  assertEquals(parseCaptionLanguage(undefined), 'auto');
});

Deno.test('captionCostUsd bills at least ten seconds and rounds up', () => {
  const tenSeconds = (10 / 3600) * 0.04;
  assertEquals(captionCostUsd(1, CAPTION_STEPS[0]), tenSeconds);
  assertEquals(captionCostUsd(0, CAPTION_STEPS[0]), tenSeconds);
  assertEquals(captionCostUsd(60, CAPTION_STEPS[0]), (60 / 3600) * 0.04);
  assertEquals(captionCostUsd(60.2, CAPTION_STEPS[0]), (61 / 3600) * 0.04);
});

Deno.test('normalizeWords cleans, orders and caps what Whisper sends', () => {
  const words = normalizeWords(
    [
      { word: ' Hello ', start: 0, end: 0.4 },
      { word: '', start: 0.4, end: 0.5 },
      { word: 'there', start: 0.3, end: 0.35 },
      { word: 'friend', start: 0.9, end: 0.8 },
      { word: 'x'.repeat(100), start: 1, end: 1.2 },
      { start: 2, end: 3 },
      null,
    ],
    60_000
  );
  assertEquals(
    words.map((w) => w.text),
    ['Hello', 'there', 'friend', 'x'.repeat(60)]
  );
  assertEquals(words[0], { text: 'Hello', startMs: 0, endMs: 400 });
  // Starts never go backwards and every word has some length.
  for (let i = 0; i < words.length; i += 1) {
    if (i > 0) assertEquals(words[i]!.startMs >= words[i - 1]!.endMs, true);
    assertEquals(words[i]!.endMs > words[i]!.startMs, true);
  }
});

Deno.test('normalizeWords drops words without a time', () => {
  assertEquals(
    normalizeWords([{ word: 'untimed' }, { word: 'nan', start: NaN, end: 1 }], 60_000),
    []
  );
});

Deno.test('normalizeWords skips words outside the clip and keeps the ones after it', () => {
  const words = [
    { word: 'early', start: -2, end: -1 },
    { word: 'one', start: 0, end: 0.5 },
    { word: 'stray', start: 90, end: 91 },
    { word: 'two', start: 1, end: 1.5 },
  ];
  assertEquals(
    normalizeWords(words, 60_000).map((word) => word.text),
    ['one', 'two']
  );
});

Deno.test('normalizeWords stops at the time limit and at the word cap', () => {
  const late = normalizeWords(
    [
      { word: 'in', start: 1, end: 2 },
      { word: 'out', start: 9, end: 10 },
    ],
    5000
  );
  assertEquals(late.length, 1);
  const many = Array.from({ length: CAPTION_MAX_WORDS + 50 }, (_, i) => ({
    word: 'a',
    start: i * 0.01,
    end: i * 0.01 + 0.005,
  }));
  assertEquals(normalizeWords(many, 60_000).length, CAPTION_MAX_WORDS);
  assertEquals(normalizeWords('nope', 1000), []);
});

Deno.test('transcribeCaptions sends word timing and returns clean words', async () => {
  let seen: { url: string; auth: string | null; form: FormData } | null = null;
  const result = await transcribeCaptions({
    keyFor: groqOnly,
    bytes: bytes(...text('OggS')),
    mime: 'audio/ogg',
    language: 'tl',
    clipSeconds: null,
    fetchImpl: ((url: string, init: RequestInit) => {
      seen = {
        url,
        auth: new Headers(init.headers).get('authorization'),
        form: init.body as FormData,
      };
      return Promise.resolve(
        new Response(
          JSON.stringify({
            language: 'tagalog',
            duration: 3.2,
            words: [{ word: 'Kumusta', start: 0, end: 0.5 }],
          }),
          { status: 200 }
        )
      );
    }) as typeof fetch,
  });
  assertEquals(result.words, [{ text: 'Kumusta', startMs: 0, endMs: 500 }]);
  assertEquals(result.seconds, 3.2);
  assertEquals(seen!.auth, 'Bearer k');
  assertEquals(seen!.form.get('response_format'), 'verbose_json');
  assertEquals(seen!.form.getAll('timestamp_granularities[]'), ['word']);
  assertEquals(seen!.form.get('language'), 'tl');
  assertEquals(seen!.form.get('model'), 'whisper-large-v3-turbo');
});

Deno.test('transcribeCaptions lets the provider detect the language when asked to', async () => {
  let form: FormData | null = null;
  await transcribeCaptions({
    keyFor: groqOnly,
    bytes: bytes(...text('OggS')),
    mime: 'audio/ogg',
    language: 'auto',
    clipSeconds: null,
    fetchImpl: ((_url: string, init: RequestInit) => {
      form = init.body as FormData;
      return Promise.resolve(new Response('{"text":""}', { status: 200 }));
    }) as typeof fetch,
  });
  assertEquals(form!.has('language'), false);
});

Deno.test('transcribeCaptions hides provider details and marks busy errors retryable', async () => {
  const run = (status: number, body = '{"error":"model whisper quota key abc"}') =>
    transcribeCaptions({
      keyFor: groqOnly,
      bytes: bytes(...text('OggS')),
      mime: 'audio/ogg',
      language: 'auto',
      clipSeconds: null,
      fetchImpl: (() => Promise.resolve(new Response(body, { status }))) as typeof fetch,
    });

  const busy = await assertRejects(() => run(429), SpeechProviderError);
  assertEquals(busy.retryable, true);
  assertEquals(busy.message.includes('quota'), false);
  assertEquals(busy.message.includes('abc'), false);
  const bad = await assertRejects(() => run(400), SpeechProviderError);
  assertEquals(bad.retryable, false);
  const down = await assertRejects(() => run(503), SpeechProviderError);
  assertEquals(down.retryable, true);
  await assertRejects(() => run(200, 'not json'), SpeechProviderError);
});

const bodyRequest = (chunks: Uint8Array[]) =>
  new Request('http://x.test', {
    method: 'POST',
    body: new ReadableStream({
      start(controller) {
        for (const chunk of chunks) controller.enqueue(chunk);
        controller.close();
      },
    }),
    // @ts-expect-error Deno needs this for a streamed request body.
    duplex: 'half',
  });

Deno.test('readBoundedBody returns the bytes when they fit', async () => {
  const body = await readBoundedBody(
    bodyRequest([new Uint8Array([1, 2]), new Uint8Array([3])]),
    10
  );
  assertEquals(Array.from(body!), [1, 2, 3]);
});

Deno.test('readBoundedBody stops at the cap even with no Content-Length', async () => {
  const body = await readBoundedBody(bodyRequest([new Uint8Array(6), new Uint8Array(6)]), 10);
  assertEquals(body, null);
});

Deno.test('readBoundedBody treats an empty body as nothing', async () => {
  assertEquals(await readBoundedBody(bodyRequest([]), 10), null);
  assertEquals(await readBoundedBody(new Request('http://x.test'), 10), null);
});

const whisperAnswer = () =>
  new Response(JSON.stringify({ duration: 2, words: [{ word: 'Hello', start: 0, end: 0.4 }] }), {
    status: 200,
  });

Deno.test(
  'a busy Groq hands the audio to OpenAI whisper-1, which is metered as the answer',
  async () => {
    const calls: Array<{ url: string; model: FormDataEntryValue | null }> = [];
    const result = await transcribeCaptions({
      bytes: bytes(...text('OggS')),
      mime: 'audio/ogg',
      language: 'auto',
      clipSeconds: null,
      keyFor: (provider) => `${provider}-key`,
      fetchImpl: ((url: string, init: RequestInit) => {
        calls.push({ url, model: (init.body as FormData).get('model') });
        return Promise.resolve(
          url.includes('groq') ? new Response('{}', { status: 503 }) : whisperAnswer()
        );
      }) as typeof fetch,
    });
    assertEquals(calls, [
      {
        url: 'https://api.groq.com/openai/v1/audio/transcriptions',
        model: 'whisper-large-v3-turbo',
      },
      { url: 'https://api.openai.com/v1/audio/transcriptions', model: 'whisper-1' },
    ]);
    assertEquals(result.step.provider, 'openai');
    assertEquals(result.words, [{ text: 'Hello', startMs: 0, endMs: 400 }]);
    assertEquals(captionCostUsd(2, result.step), (2 / 3600) * 0.36);
  }
);

const brokenBody = (error: Error) =>
  new Response(new ReadableStream({ pull: (controller) => controller.error(error) }));

for (const [name, answer] of [
  ['stalls past its timeout', () => brokenBody(new DOMException('Timed out.', 'TimeoutError'))],
  ['breaks off', () => brokenBody(new TypeError('connection reset'))],
  ['is not JSON', () => new Response('<html>')],
  ['has no transcript', () => Response.json({})],
  ['has an empty word list and no transcript', () => Response.json({ words: [] })],
  ['is null', () => Response.json(null)],
  ['has no words', () => Response.json({ text: 'Hello', words: [] })],
  [
    'has timings but no words',
    () => Response.json({ text: 'Hello', words: [{ word: '', start: 0, end: 1 }] }),
  ],
  [
    'says the spend limit is reached',
    () => Response.json({ error: { code: 'blocked_api_access' } }, { status: 400 }),
  ],
  ['says the model is gone', () => new Response('{}', { status: 404 })],
  [
    'says the model is retired',
    () => Response.json({ error: { code: 'model_decommissioned' } }, { status: 400 }),
  ],
  [
    'has no word with both times',
    () =>
      Response.json({
        text: 'Hi you',
        words: [
          { word: 'Hi', start: 0 },
          { word: 'you', end: 1 },
        ],
      }),
  ],
  ['asks for payment', () => new Response('', { status: 402 })],
  [
    'has only words past the end of the clip',
    () => Response.json({ text: 'Hello', words: [{ word: 'Hello', start: 900, end: 901 }] }),
  ],
  ['has no word timings', () => Response.json({ text: 'Hello', words: [{ word: 'Hello' }] })],
] as const) {
  Deno.test(`a Groq answer that ${name} still goes to OpenAI`, async () => {
    const urls: string[] = [];
    const result = await transcribeCaptions({
      bytes: bytes(...text('OggS')),
      mime: 'audio/ogg',
      language: 'auto',
      clipSeconds: null,
      keyFor: (provider) => `${provider}-key`,
      fetchImpl: ((url: string) => {
        urls.push(url);
        return Promise.resolve(url.includes('groq') ? answer() : whisperAnswer());
      }) as typeof fetch,
    });
    assertEquals(urls.length, 2);
    assertEquals(result.step.provider, 'openai');
  });
}

Deno.test('only a step with another one after it gets the short timeout', async () => {
  const realTimeout = AbortSignal.timeout;
  const run = async (keyFor: (provider: string) => string | undefined) => {
    const timeouts: number[] = [];
    AbortSignal.timeout = (ms) => {
      timeouts.push(ms);
      return realTimeout.call(AbortSignal, 1_000);
    };
    try {
      await transcribeCaptions({
        bytes: bytes(...text('OggS')),
        mime: 'audio/ogg',
        language: 'auto',
        clipSeconds: null,
        keyFor,
        fetchImpl: ((url: string) =>
          Promise.resolve(
            url.includes('groq') && keyFor('openai')
              ? new Response('{}', { status: 503 })
              : whisperAnswer()
          )) as typeof fetch,
      });
    } finally {
      AbortSignal.timeout = realTimeout;
    }
    return timeouts;
  };
  assertEquals(await run((provider) => `${provider}-key`), [25_000]);
  assertEquals(await run(groqOnly), []);
});

for (const [name, words, provider, kept] of [
  ['only after the clip ends', [{ word: 'Late', start: 20, end: 21 }], 'openai', ['Hello']],
  [
    'partly after the clip ends',
    [
      { word: 'In', start: 1, end: 2 },
      { word: 'Late', start: 20, end: 21 },
    ],
    'groq',
    ['In'],
  ],
] as const) {
  Deno.test(`words ${name} never reach a 10 second clip`, async () => {
    const result = await transcribeCaptions({
      bytes: bytes(...text('OggS')),
      mime: 'audio/ogg',
      language: 'auto',
      clipSeconds: 10,
      keyFor: (id) => `${id}-key`,
      fetchImpl: ((url: string) =>
        Promise.resolve(
          url.includes('groq') ? Response.json({ text: 'Hello', words }) : whisperAnswer()
        )) as typeof fetch,
    });
    assertEquals(result.step.provider, provider);
    assertEquals(
      result.words.map((word) => word.text),
      [...kept]
    );
  });
}

Deno.test('a silent clip is a valid empty answer', async () => {
  const result = await transcribeCaptions({
    bytes: bytes(...text('OggS')),
    mime: 'audio/ogg',
    language: 'auto',
    clipSeconds: null,
    keyFor: (provider) => `${provider}-key`,
    fetchImpl: (() => Promise.resolve(Response.json({ text: '', duration: 4 }))) as typeof fetch,
  });
  assertEquals(result.words, []);
  assertEquals(result.step.provider, 'groq');
});

Deno.test('a Groq failure after the caller cancelled does not start OpenAI', async () => {
  const caller = new AbortController();
  const urls: string[] = [];
  await assertRejects(() =>
    transcribeCaptions({
      bytes: bytes(...text('OggS')),
      mime: 'audio/ogg',
      language: 'auto',
      clipSeconds: null,
      keyFor: (provider) => `${provider}-key`,
      signal: caller.signal,
      fetchImpl: ((url: string) => {
        urls.push(url);
        caller.abort();
        return Promise.resolve(new Response('{}', { status: 503 }));
      }) as typeof fetch,
    })
  );
  assertEquals(urls.length, 1);
});

Deno.test('a caller that cancels mid-answer does not start OpenAI', async () => {
  const urls: string[] = [];
  await assertRejects(
    () =>
      transcribeCaptions({
        bytes: bytes(...text('OggS')),
        mime: 'audio/ogg',
        language: 'auto',
        clipSeconds: null,
        keyFor: (provider) => `${provider}-key`,
        fetchImpl: ((url: string) => {
          urls.push(url);
          return Promise.resolve(brokenBody(new DOMException('Cancelled.', 'AbortError')));
        }) as typeof fetch,
      }),
    DOMException
  );
  assertEquals(urls.length, 1);
});

for (const [name, body] of [
  ['rejects as invalid', () => '{}'],
  [
    'rejects with an error that never arrives',
    () => brokenBody(new DOMException('Timed out.', 'TimeoutError')).body,
  ],
] as const) {
  Deno.test(`audio Groq ${name} is not sent to OpenAI too`, async () => {
    let calls = 0;
    await assertRejects(
      () =>
        transcribeCaptions({
          bytes: bytes(...text('OggS')),
          mime: 'audio/ogg',
          language: 'auto',
          clipSeconds: null,
          keyFor: (provider) => `${provider}-key`,
          fetchImpl: (() => {
            calls++;
            return Promise.resolve(new Response(body(), { status: 400 }));
          }) as typeof fetch,
        }),
      SpeechProviderError
    );
    assertEquals(calls, 1);
  });
}

Deno.test('with only an OpenAI key, captions go straight to OpenAI', async () => {
  const urls: string[] = [];
  await transcribeCaptions({
    bytes: bytes(...text('OggS')),
    mime: 'audio/ogg',
    language: 'auto',
    clipSeconds: null,
    keyFor: (provider) => (provider === 'openai' ? 'o' : undefined),
    fetchImpl: ((url: string) => {
      urls.push(url);
      return Promise.resolve(whisperAnswer());
    }) as typeof fetch,
  });
  assertEquals(urls, ['https://api.openai.com/v1/audio/transcriptions']);
});

Deno.test('no speech key at all is a not-configured error, not a retry', async () => {
  const err = await assertRejects(
    () =>
      transcribeCaptions({
        bytes: bytes(...text('OggS')),
        mime: 'audio/ogg',
        language: 'auto',
        clipSeconds: null,
        keyFor: () => undefined,
      }),
    SpeechProviderError
  );
  assertEquals(err.retryable, false);
});

Deno.test('OpenAI at its budget cap never gets the audio', async () => {
  const savedCap = Deno.env.get('AI_BUDGET_USD_OPENAI');
  Deno.env.set('AI_BUDGET_USD_OPENAI', '10');
  resetProviderBudgetForTests();
  setProviderSpendReaderForTests(() => Promise.resolve(10));
  const urls: string[] = [];
  try {
    await assertRejects(
      () =>
        transcribeCaptions({
          bytes: bytes(...text('OggS')),
          mime: 'audio/ogg',
          language: 'auto',
          clipSeconds: null,
          keyFor: (provider) => `${provider}-key`,
          fetchImpl: ((url: string) => {
            urls.push(url);
            return Promise.resolve(new Response('{}', { status: 503 }));
          }) as typeof fetch,
        }),
      SpeechProviderError
    );
    assertEquals(urls, ['https://api.groq.com/openai/v1/audio/transcriptions']);
  } finally {
    resetProviderBudgetForTests();
    if (savedCap === undefined) Deno.env.delete('AI_BUDGET_USD_OPENAI');
    else Deno.env.set('AI_BUDGET_USD_OPENAI', savedCap);
  }
});
