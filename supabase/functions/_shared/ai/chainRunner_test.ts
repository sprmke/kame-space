/** One test per row of the failover table in chainRunner.ts. No network: steps are fakes. */
import { assert, assertEquals, assertRejects } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import type { ChainStep } from '../aiModelRouter.ts';
import { isStepDown, resetBreakersForTests, runChain } from './chainRunner.ts';
import { AiProviderError, type AiErrorCode } from './llmTransport.ts';

const step = (provider: ChainStep['provider'], model = `${provider}-model`): ChainStep => ({
  provider,
  model,
  inputUsdPer1M: 1,
  outputUsdPer1M: 2,
  timeoutMs: 1_000,
});

const CLAUDE = step('anthropic');
const OPENAI = step('openai');
const GROQ = step('groq');

const notConfigured = () => new AiProviderError('gemini', 'not_configured', 'none');
const options = { deadlineMs: 30_000, notConfigured, pii: false };

const fail = (code: AiErrorCode, status: number | null = null, retryAfter: string | null = null) =>
  new AiProviderError('anthropic', code, code, status, retryAfter);

/** Runs a chain where `failures` maps a provider to the error it throws; others answer. */
function run(
  steps: ChainStep[],
  failures: Partial<Record<ChainStep['provider'], AiProviderError>>
) {
  const tried: string[] = [];
  const result = runChain(
    steps,
    (s) => {
      tried.push(s.provider);
      const err = failures[s.provider];
      return err ? Promise.reject(err) : Promise.resolve(`answer from ${s.provider}`);
    },
    options
  );
  return { result, tried };
}

function setup() {
  resetBreakersForTests();
}

Deno.test('runChain - first healthy step answers, no fallback flagged', async () => {
  setup();
  const { result, tried } = run([CLAUDE, OPENAI], {});
  const out = await result;
  assertEquals(
    [out.value, out.step.provider, out.fallbackUsed],
    ['answer from anthropic', 'anthropic', false]
  );
  assertEquals(tried, ['anthropic']);
});

Deno.test(
  'runChain - credits exhausted: next step at once, provider down for an hour',
  async () => {
    setup();
    const first = run([CLAUDE, OPENAI], { anthropic: fail('quota_exhausted', 400) });
    assertEquals((await first.result).step.provider, 'openai');
    assertEquals((await first.result).fallbackUsed, true);
    assertEquals(isStepDown(CLAUDE), true);
    assertEquals(isStepDown(CLAUDE, Date.now() + 59 * 60_000), true);
    assertEquals(isStepDown(CLAUDE, Date.now() + 61 * 60_000), false);
    const second = run([CLAUDE, OPENAI], {});
    assertEquals((await second.result).step.provider, 'openai');
    assertEquals(second.tried, ['openai']);
  }
);

Deno.test('runChain - 429: next step, down for retry-after (or 60 s without it)', async () => {
  setup();
  await run([CLAUDE, OPENAI], { anthropic: fail('rate_limited', 429, '5') }).result;
  assertEquals(isStepDown(CLAUDE, Date.now() + 4_000), true);
  assertEquals(isStepDown(CLAUDE, Date.now() + 6_000), false);

  await run([OPENAI, GROQ], { openai: fail('rate_limited', 429) }).result;
  assertEquals(isStepDown(OPENAI, Date.now() + 59_000), true);
  assertEquals(isStepDown(OPENAI, Date.now() + 61_000), false);
});

Deno.test(
  'runChain - 5xx, timeout, network: next step; down 60 s after 3 failures in 2 minutes',
  async () => {
    setup();
    for (const code of ['provider_error', 'timeout'] as const) {
      const { result } = run([CLAUDE, OPENAI], { anthropic: fail(code, 503) });
      assertEquals((await result).step.provider, 'openai');
      assertEquals(isStepDown(CLAUDE), false);
    }
    await run([CLAUDE, OPENAI], { anthropic: fail('network') }).result;
    assertEquals(isStepDown(CLAUDE), true);
    assertEquals(isStepDown(CLAUDE, Date.now() + 61_000), false);
  }
);

Deno.test('runChain - a success clears earlier transient failures', async () => {
  setup();
  await run([CLAUDE, OPENAI], { anthropic: fail('timeout') }).result;
  await run([CLAUDE, OPENAI], { anthropic: fail('timeout') }).result;
  await run([CLAUDE, OPENAI], {}).result;
  await run([CLAUDE, OPENAI], { anthropic: fail('timeout') }).result;
  assertEquals(isStepDown(CLAUDE), false);
});

Deno.test('runChain - auth error: next step, provider down for an hour', async () => {
  setup();
  const { result } = run([CLAUDE, OPENAI], { anthropic: fail('auth', 401) });
  assertEquals((await result).step.provider, 'openai');
  assertEquals(isStepDown(CLAUDE, Date.now() + 59 * 60_000), true);
});

Deno.test('runChain - 400 stops when only the same adapter is left', async () => {
  setup();
  const { result, tried } = run([OPENAI, GROQ], { openai: fail('bad_request', 400) });
  const err = await assertRejects(() => result, AiProviderError);
  assertEquals(err.code, 'bad_request');
  assertEquals(tried, ['openai']);
  assertEquals(isStepDown(OPENAI), false);
});

Deno.test('runChain - 400 fails over to a step with another adapter', async () => {
  setup();
  const { result, tried } = run([CLAUDE, OPENAI], { anthropic: fail('bad_request', 400) });
  assertEquals((await result).step.provider, 'openai');
  assertEquals(tried, ['anthropic', 'openai']);
  assertEquals(isStepDown(CLAUDE), false);
});

Deno.test('runChain - 400 on Gemini skips the other Gemini pool and reaches Groq', async () => {
  setup();
  const free = step('gemini_free', 'gemini-2.5-flash');
  const paid = step('gemini_paid', 'gemini-2.5-flash');
  const { result, tried } = run([free, paid, GROQ], { gemini_free: fail('bad_request', 400) });
  assertEquals((await result).step.provider, 'groq');
  assertEquals(tried, ['gemini_free', 'groq']);
});

Deno.test('runChain - caller abort stops the chain', async () => {
  setup();
  const { result, tried } = run([CLAUDE, OPENAI], { anthropic: fail('aborted') });
  assertEquals((await assertRejects(() => result, AiProviderError)).code, 'aborted');
  assertEquals(tried, ['anthropic']);
});

Deno.test('runChain - an empty answer tries the next step once, then stops', async () => {
  setup();
  const empty = fail('empty_response');
  const { result, tried } = run([CLAUDE, OPENAI, GROQ], { anthropic: empty, openai: empty });
  assertEquals((await assertRejects(() => result, AiProviderError)).code, 'empty_response');
  assertEquals(tried, ['anthropic', 'openai']);
});

Deno.test('runChain - not_configured moves on without tripping the breaker', async () => {
  setup();
  const { result } = run([CLAUDE, OPENAI], { anthropic: fail('not_configured') });
  assertEquals((await result).step.provider, 'openai');
  assertEquals(isStepDown(CLAUDE), false);
});

Deno.test(
  'runChain - every step down: runs the chain anyway (breaker never disables a feature)',
  async () => {
    setup();
    await run([CLAUDE], { anthropic: fail('quota_exhausted') }).result.catch(() => undefined);
    assertEquals(isStepDown(CLAUDE), true);
    const { result, tried } = run([CLAUDE], {});
    assertEquals((await result).value, 'answer from anthropic');
    assertEquals(tried, ['anthropic']);
  }
);

Deno.test('runChain - no step to run throws the not-configured error', async () => {
  setup();
  const err = await assertRejects(
    () => runChain([], () => Promise.resolve('x'), options),
    AiProviderError
  );
  assertEquals(err.code, 'not_configured');
});

Deno.test('runChain - last error is thrown when every step fails over', async () => {
  setup();
  const { result, tried } = run([CLAUDE, OPENAI], {
    anthropic: fail('rate_limited', 429),
    openai: new AiProviderError('openai', 'provider_error', 'down', 500),
  });
  const err = await assertRejects(() => result, AiProviderError);
  assertEquals([err.provider, err.code], ['openai', 'provider_error']);
  assertEquals(tried, ['anthropic', 'openai']);
});

Deno.test(
  'runChain - no fallback starts with less than a second of the deadline left',
  async () => {
    setup();
    const tried: string[] = [];
    const err = await assertRejects(
      () =>
        runChain(
          [CLAUDE, OPENAI],
          async (s, ctx) => {
            tried.push(s.provider);
            await new Promise((r) => setTimeout(r, Math.max(0, ctx.deadlineAt - Date.now() - 500)));
            throw fail('timeout');
          },
          { ...options, deadlineMs: 1_200 }
        ),
      AiProviderError
    );
    assertEquals(err.code, 'timeout');
    assertEquals(tried, ['anthropic']);
  }
);

Deno.test('runChain - no failover once output has streamed to the caller', async () => {
  setup();
  const tried: string[] = [];
  const err = await assertRejects(
    () =>
      runChain(
        [CLAUDE, OPENAI],
        (s, ctx) => {
          tried.push(s.provider);
          ctx.markStreamed();
          return Promise.reject(fail('network'));
        },
        options
      ),
    AiProviderError
  );
  assertEquals(err.code, 'network');
  assertEquals(tried, ['anthropic']);
});

Deno.test('runChain - the breaker is per provider and model', async () => {
  setup();
  const lite = step('gemini_free', 'gemini-3.1-flash-lite');
  const flash = step('gemini_free', 'gemini-2.5-flash');
  await run([lite, GROQ], { gemini_free: fail('rate_limited', 429) }).result;
  assertEquals([isStepDown(lite), isStepDown(flash)], [true, false]);
});

Deno.test('runChain - the thrown error names the model of the step that failed', async () => {
  setup();
  const { result } = run([CLAUDE], { anthropic: fail('provider_error', 500) });
  const err = await assertRejects(() => result, AiProviderError);
  assertEquals(err.model, 'anthropic-model');
});

Deno.test(
  'runChain - a timeout caused by the call deadline does not count against the provider',
  async () => {
    setup();
    for (let i = 0; i < 3; i++) {
      await assertRejects(() =>
        runChain([CLAUDE], () => Promise.reject(fail('timeout')), { ...options, deadlineMs: 500 })
      );
    }
    assertEquals(isStepDown(CLAUDE), false);
  }
);

Deno.test(
  'runChain - the tool loop leaves half of the time to a retry model on the same keys',
  async () => {
    setup();
    const lite = step('gemini_free', 'gemini-3.1-flash-lite');
    const flash = step('gemini_free', 'gemini-2.5-flash');
    const left: number[] = [];
    await runChain(
      [lite, flash],
      (s, ctx) => {
        left.push(ctx.deadlineAt - Date.now());
        return s === flash ? Promise.resolve('ok') : Promise.reject(fail('timeout'));
      },
      { ...options, deadlineMs: 10_000, toolLoop: true }
    );
    assertEquals(
      left.map((ms) => Math.round(ms / 1000)),
      [5, 10]
    );
  }
);

Deno.test('runChain - a tool loop step keeps its whole timeout when both models fit', async () => {
  for (const [deadlineMs, expected] of [
    [110_000, 54],
    [60_000, 45],
    [50_000, 36],
    [20_000, 9],
  ]) {
    setup();
    let leftMs = 0;
    await runChain(
      [
        { ...step('gemini_free'), timeoutMs: 45_000 },
        { ...step('gemini_paid'), timeoutMs: 45_000 },
        CLAUDE,
      ],
      (_, ctx) => {
        leftMs ||= ctx.deadlineAt - Date.now();
        return Promise.resolve('ok');
      },
      { ...options, deadlineMs, toolLoop: true }
    );
    assert(Math.abs(leftMs - expected * 1000) < 1500, `${leftMs} ms of ${deadlineMs}`);
  }
});

Deno.test('runChain - the tool loop and text calls do not pause each other', async () => {
  for (const toolLoop of [true, false]) {
    setup();
    const run = (loop: boolean) => {
      const tried: string[] = [];
      const attempt = (s: ChainStep) => {
        tried.push(s.provider);
        return s === CLAUDE ? Promise.reject(fail('rate_limited')) : Promise.resolve('ok');
      };
      return runChain([CLAUDE, OPENAI], attempt, { ...options, toolLoop: loop }).then(() => tried);
    };
    assertEquals(await run(toolLoop), ['anthropic', 'openai']);
    assertEquals(await run(toolLoop), ['openai']);
    assertEquals(await run(!toolLoop), ['anthropic', 'openai']);
  }
});

Deno.test('runChain - a step cut at its half of the time does not count as an outage', async () => {
  setup();
  for (let i = 0; i < 3; i++) {
    const { step: answered } = await runChain(
      [{ ...CLAUDE, timeoutMs: 45_000 }, OPENAI],
      async (s, ctx) => {
        if (s.provider === 'openai') return 'ok';
        await new Promise((r) => setTimeout(r, Math.max(0, ctx.deadlineAt - Date.now())));
        throw fail('timeout');
      },
      { ...options, deadlineMs: 2_600, toolLoop: true }
    );
    assertEquals(answered, OPENAI);
  }
  assertEquals(isStepDown(CLAUDE, Date.now(), true), false);
});

Deno.test(
  'runChain - a timeout skips the same model on the other key pool and reaches Groq',
  async () => {
    setup();
    const free = step('gemini_free', 'gemini-2.5-flash');
    const paid = step('gemini_paid', 'gemini-2.5-flash');
    const tried: string[] = [];
    const out = await runChain(
      [free, paid, GROQ],
      (s) => {
        tried.push(s.provider);
        return s.provider === 'groq'
          ? Promise.resolve('from groq')
          : Promise.reject(fail('timeout'));
      },
      options
    );
    assertEquals(out.value, 'from groq');
    assertEquals(tried, ['gemini_free', 'groq']);
  }
);

Deno.test('runChain - an empty answer skips the same model on the other key pool', async () => {
  setup();
  const free = step('gemini_free', 'gemini-2.5-flash');
  const paid = step('gemini_paid', 'gemini-2.5-flash');
  const { result, tried } = run([free, paid, GROQ], { gemini_free: fail('empty_response') });
  assertEquals((await result).step.provider, 'groq');
  assertEquals(tried, ['gemini_free', 'groq']);
});

Deno.test('runChain - a rate limit still tries the same model on the other key pool', async () => {
  setup();
  const free = step('gemini_free', 'gemini-2.5-flash');
  const paid = step('gemini_paid', 'gemini-2.5-flash');
  const { result, tried } = run([free, paid, GROQ], { gemini_free: fail('rate_limited', 429) });
  assertEquals((await result).step.provider, 'gemini_paid');
  assertEquals(tried, ['gemini_free', 'gemini_paid']);
});

Deno.test('runChain - a step that answers while down is healthy again', async () => {
  setup();
  await run([CLAUDE], { anthropic: fail('quota_exhausted') }).result.catch(() => undefined);
  assertEquals(isStepDown(CLAUDE), true);
  await run([CLAUDE], {}).result;
  assertEquals(isStepDown(CLAUDE), false);
});

Deno.test(
  'runChain - a slow first provider leaves each later provider at least a second',
  async () => {
    setup();
    const realNow = Date.now;
    let now = 1_000_000;
    Date.now = () => now;
    try {
      const free = step('gemini_free', 'gemini-2.5-flash');
      const paid = step('gemini_paid', 'gemini-2.5-flash');
      const budgets: Record<string, number> = {};
      const out = await runChain(
        [free, paid, GROQ],
        (s, ctx) => {
          budgets[s.provider] = ctx.deadlineAt - now;
          if (s.provider === 'groq') return Promise.resolve('from groq');
          now = ctx.deadlineAt;
          return Promise.reject(fail('timeout'));
        },
        { ...options, deadlineMs: 60_000 }
      );
      assertEquals(out.value, 'from groq');
      assertEquals(budgets, { gemini_free: 57_500, groq: 2_500 });
      assertEquals(isStepDown(free), false);
    } finally {
      Date.now = realNow;
    }
  }
);

Deno.test(
  'runChain - a step that settles just after its cutoff still leaves Groq its turn',
  async () => {
    setup();
    const realNow = Date.now;
    let now = 1_000_000;
    Date.now = () => now;
    try {
      const free = step('gemini_free', 'gemini-2.5-flash');
      const tried: string[] = [];
      const out = await runChain(
        [free, GROQ],
        (s, ctx) => {
          tried.push(s.provider);
          if (s.provider === 'groq') return Promise.resolve('from groq');
          now = ctx.deadlineAt + 200;
          return Promise.reject(fail('timeout'));
        },
        { ...options, deadlineMs: 60_000 }
      );
      assertEquals(out.value, 'from groq');
      assertEquals(tried, ['gemini_free', 'groq']);
    } finally {
      Date.now = realNow;
    }
  }
);

Deno.test(
  'runChain - a full timeout counts even when the deadline cut the last retry',
  async () => {
    const realNow = Date.now;
    let now = 1_000_000;
    Date.now = () => now;
    // Three rounds; the deadline cuts the slow step after about 5 s each time.
    const downAfter = async (hung: boolean) => {
      setup();
      const slow = step('gemini_free', 'gemini-2.5-flash');
      for (let round = 0; round < 3; round++) {
        await runChain(
          [slow, CLAUDE],
          (s, ctx) => {
            if (s.provider === 'anthropic') return Promise.resolve('ok');
            now = ctx.deadlineAt;
            return Promise.reject(Object.assign(fail('timeout'), { hung }));
          },
          { ...options, deadlineMs: 12_000, toolLoop: true }
        );
      }
      return isStepDown(slow, now, true);
    };
    try {
      assertEquals([await downAfter(true), await downAfter(false)], [true, false]);
    } finally {
      Date.now = realNow;
    }
  }
);

Deno.test('runChain - a PII feature never calls a provider that may not see PII', async () => {
  setup();
  const tried: string[] = [];
  const out = await runChain(
    [step('opencode_go'), GROQ],
    (s) => {
      tried.push(s.provider);
      return Promise.resolve(`answer from ${s.provider}`);
    },
    { ...options, pii: true }
  );
  assertEquals([out.step.provider, out.fallbackUsed, tried], ['groq', true, ['groq']]);
});

Deno.test('runChain - a PII feature with only PII-barred steps is not configured', async () => {
  setup();
  await assertRejects(
    () =>
      runChain([step('opencode_go')], () => Promise.resolve('leaked'), { ...options, pii: true }),
    AiProviderError,
    'none'
  );
});

Deno.test('runChain - reports each breaker trip once, with its reason and end time', async () => {
  setup();
  const trips: unknown[] = [];
  const call = (code: AiErrorCode) =>
    runChain(
      [CLAUDE, OPENAI],
      (s) => (s.provider === 'anthropic' ? Promise.reject(fail(code)) : Promise.resolve('ok')),
      { ...options, onTrip: (t) => trips.push([t.step.provider, t.code, t.downUntil > Date.now()]) }
    );
  await call('network');
  await call('network');
  assertEquals(trips, []);
  await call('network');
  assertEquals(trips, [['anthropic', 'network', true]]);
  setup();
  await call('empty_response');
  await call('quota_exhausted');
  await call('quota_exhausted');
  assertEquals(trips.slice(1), [['anthropic', 'quota_exhausted', true]]);
});
