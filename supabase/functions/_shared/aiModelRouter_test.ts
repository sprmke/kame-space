import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { AI_CHAIN_OVERRIDE_FEATURES } from '../../../scripts/dev/env-file-schemas.mjs';
import {
  AI_FEATURES,
  getModelConfig,
  GROQ_FALLBACK_MODEL,
  hostCostUsd,
  estimateTokenCostUsd,
  type AiFeature,
  type ChainStep,
} from './aiModelRouter.ts';

/** Fallback behaviour before provider chains (groqFallback / fallbackModel, Dec 20, 2026). */
const BEFORE_CHAINS: Record<AiFeature, { groq: boolean; toolLoopRetry?: string }> = {
  identity_extraction: { groq: true },
  receipt_validation: { groq: true },
  inbox_suggest: { groq: true, toolLoopRetry: 'gemini-2.5-flash' },
  inbox_auto_reply: { groq: true, toolLoopRetry: 'gemini-2.5-flash' },
  marketing_caption: { groq: true },
  marketing_template: { groq: true },
  marketing_image_prompt_enhance: { groq: false },
  marketing_video_prompt_enhance: { groq: false },
  import_column_map: { groq: true },
  voice_polish: { groq: false },
  ai_integration_verify: { groq: false },
  booking_ai_summary_guests: { groq: true },
  booking_ai_summary_pets: { groq: true },
  booking_ai_summary_pricing: { groq: true },
  voice_receptionist: { groq: false },
  dashboard_assistant: { groq: false },
  dashboard_assistant_complex: { groq: false },
  smart_pricing: { groq: false },
  host_analytics: { groq: false },
  review_draft: { groq: true },
  marketing_image_generate: { groq: false },
  marketing_plan_brief: { groq: true },
  marketing_video_generate: { groq: false },
  marketing_trends_classify: { groq: true },
  marketing_video_captions: { groq: false },
};

const OVERRIDE_ENV = [
  'GEMINI_MODEL_OVERRIDE',
  'GEMINI_MODEL_OVERRIDE_MARKETING_CAPTION',
  'AI_CHAIN_OVERRIDE_MARKETING_CAPTION',
  'AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION',
  'AI_CHAIN_OVERRIDE_IMPORT_COLUMN_MAP',
  'AI_CHAIN_OVERRIDE_HOST_ANALYTICS',
  'AI_CHAIN_OVERRIDE_SMART_PRICING',
  'AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT_COMPLEX',
  'AI_CHAIN_OVERRIDE_INBOX_AUTO_REPLY',
  'AI_CHAIN_OVERRIDE_STRICT',
  'OPENCODE_GO_MODEL',
];

function withEnv(env: Record<string, string>, fn: () => void) {
  const saved = Object.fromEntries(OVERRIDE_ENV.map((k) => [k, Deno.env.get(k)]));
  for (const k of OVERRIDE_ENV) Deno.env.delete(k);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  try {
    fn();
  } finally {
    for (const k of OVERRIDE_ENV) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

/**
 * Features moved to Claude and OpenAI first after their live evals (issue #787): the credit
 * providers in eval order, and whether Groq stays last.
 */
const CREDITS_FIRST: Partial<
  Record<AiFeature, { credits: Array<'anthropic' | 'openai'>; groq: boolean }>
> = {
  receipt_validation: { credits: ['anthropic', 'openai'], groq: true },
  import_column_map: { credits: ['anthropic', 'openai'], groq: true },
  booking_ai_summary_pets: { credits: ['openai', 'anthropic'], groq: true },
  // Claude never returned the guest's age, which production compares with the form.
  booking_ai_summary_guests: { credits: ['openai'], groq: true },
  booking_ai_summary_pricing: { credits: ['openai', 'anthropic'], groq: true },
  smart_pricing: { credits: ['openai', 'anthropic'], groq: false },
  // Claude failed this eval (schema errors and timeouts), so it is left out.
  host_analytics: { credits: ['openai'], groq: false },
  // OpenAI missed the dashboard trajectory gate, so it is left out (issue #788).
  dashboard_assistant: { credits: ['anthropic'], groq: false },
};

const TIER_MODELS = {
  flash_lite: {
    anthropic: { model: 'claude-haiku-5-5', inputUsdPer1M: 0.1, outputUsdPer1M: 0.5 },
    openai: { model: 'gpt-5.4-nano', inputUsdPer1M: 0.2, outputUsdPer1M: 1.25 },
  },
  flash: {
    anthropic: { model: 'claude-sonnet-5-5', inputUsdPer1M: 2, outputUsdPer1M: 10 },
    openai: { model: 'gpt-5.4-mini', inputUsdPer1M: 0.75, outputUsdPer1M: 4.5 },
  },
} as const;

const NON_PII: ReadonlySet<AiFeature> = new Set([
  'ai_integration_verify',
  'marketing_caption',
  'marketing_template',
  'marketing_image_prompt_enhance',
  'marketing_video_prompt_enhance',
  'marketing_image_generate',
  'marketing_video_generate',
  'marketing_plan_brief',
  'marketing_trends_classify',
  'smart_pricing',
]);

Deno.test('getModelConfig - each chain is credits first or the order before chains', () => {
  withEnv({}, () => {
    for (const feature of AI_FEATURES) {
      const config = getModelConfig(feature);
      const before = BEFORE_CHAINS[feature];
      const gemini = (provider: 'gemini_free' | 'gemini_paid') => ({
        provider,
        model: config.model,
        inputUsdPer1M: config.inputUsdPer1M,
        outputUsdPer1M: config.outputUsdPer1M,
        timeoutMs: config.timeoutMs,
      });
      const tier = config.tier === 'flash_lite' ? 'flash_lite' : 'flash';
      const credits = CREDITS_FIRST[feature];
      const groq =
        (credits?.groq ?? before.groq)
          ? [{ provider: 'groq' as const, ...GROQ_FALLBACK_MODEL, timeoutMs: config.timeoutMs }]
          : [];
      const expected: ChainStep[] = credits
        ? [
            ...credits.credits.map((provider) => ({
              provider,
              ...TIER_MODELS[tier][provider],
              timeoutMs: config.timeoutMs,
            })),
            gemini('gemini_paid'),
            gemini('gemini_free'),
            ...groq,
          ]
        : [gemini('gemini_free'), gemini('gemini_paid'), ...groq];
      assertEquals(
        config.chain.filter((s) => !s.toolLoopOnly),
        expected,
        feature
      );
      assertEquals(
        config.chain.filter((s) => s.toolLoopOnly).map((s) => `${s.provider}:${s.model}`),
        before.toolLoopRetry
          ? [`gemini_free:${before.toolLoopRetry}`, `gemini_paid:${before.toolLoopRetry}`]
          : [],
        feature
      );
      assertEquals(config.deadlineMs, config.timeoutMs * 3, feature);
      assertEquals(config.pii, !NON_PII.has(feature), feature);
    }
  });
});

Deno.test('getModelConfig - OpenCode Go stays out of credits-first chains until evaluated', () => {
  withEnv({ OPENCODE_GO_MODEL: 'glm-test' }, () => {
    for (const feature of Object.keys(CREDITS_FIRST) as AiFeature[]) {
      const providers = getModelConfig(feature).chain.map((s) => s.provider);
      assertEquals(providers.includes('opencode_go'), false, feature);
    }
  });
});

Deno.test('getModelConfig - GEMINI_MODEL_OVERRIDE changes the Gemini steps only', () => {
  withEnv({ GEMINI_MODEL_OVERRIDE_MARKETING_CAPTION: 'gemini-x' }, () => {
    const config = getModelConfig('marketing_caption');
    assertEquals(config.model, 'gemini-x');
    assertEquals(
      config.chain.map((s) => `${s.provider}:${s.model}`),
      ['gemini_free:gemini-x', 'gemini_paid:gemini-x', `groq:${GROQ_FALLBACK_MODEL.model}`]
    );
  });
});

Deno.test(
  'getModelConfig - AI_CHAIN_OVERRIDE reorders and adds providers at the feature tier',
  () => {
    withEnv({ AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'anthropic, groq,nope,gemini_paid' }, () => {
      const config = getModelConfig('marketing_caption');
      assertEquals(
        config.chain.map((s) => `${s.provider}:${s.model}`),
        [
          'anthropic:claude-haiku-5-5',
          `groq:${GROQ_FALLBACK_MODEL.model}`,
          `gemini_paid:${config.model}`,
        ]
      );
      assertEquals(config.chain[0].inputUsdPer1M, 0.1);
    });
    withEnv({ AI_CHAIN_OVERRIDE_SMART_PRICING: 'openai' }, () => {
      const step = getModelConfig('smart_pricing').chain[0];
      assertEquals(
        [step.provider, step.model, step.outputUsdPer1M],
        ['openai', 'gpt-5.4-mini', 4.5]
      );
    });
  }
);

Deno.test('getModelConfig - OpenCode Go needs OPENCODE_GO_MODEL and never gets guest data', () => {
  withEnv({ AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go' }, () => {
    assertEquals(getModelConfig('marketing_caption').chain[0].provider, 'gemini_free');
  });
  withEnv(
    {
      AI_CHAIN_OVERRIDE_MARKETING_CAPTION: 'opencode_go',
      AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: 'opencode_go,gemini_free',
      AI_CHAIN_OVERRIDE_IMPORT_COLUMN_MAP: 'opencode_go,gemini_paid',
      AI_CHAIN_OVERRIDE_HOST_ANALYTICS: 'opencode_go,gemini_paid',
      OPENCODE_GO_MODEL: 'glm-test',
    },
    () => {
      assertEquals(
        getModelConfig('marketing_caption').chain.map((s) => `${s.provider}:${s.model}`),
        ['opencode_go:glm-test']
      );
      assertEquals(
        getModelConfig('receipt_validation').chain.map((s) => s.provider),
        ['gemini_free']
      );
      for (const feature of ['import_column_map', 'host_analytics'] as const) {
        assertEquals(
          getModelConfig(feature).chain.map((s) => s.provider),
          ['gemini_paid'],
          feature
        );
      }
    }
  );
});

Deno.test(
  'getModelConfig - an override emptied by the guest-data rule keeps the default chain',
  () => {
    withEnv(
      { AI_CHAIN_OVERRIDE_RECEIPT_VALIDATION: 'opencode_go', OPENCODE_GO_MODEL: 'glm-test' },
      () => {
        assertEquals(
          getModelConfig('receipt_validation').chain.map((s) => s.provider),
          ['anthropic', 'openai', 'gemini_paid', 'gemini_free', 'groq']
        );
      }
    );
  }
);

Deno.test('env schema keeps an AI_CHAIN_OVERRIDE key for every AI feature', () => {
  assertEquals([...AI_CHAIN_OVERRIDE_FEATURES].sort(), [...AI_FEATURES].sort());
});

Deno.test(
  'hostCostUsd - a credits-first answer never costs hosts more than the feature price',
  () => {
    withEnv({}, () => {
      const receipt = getModelConfig('receipt_validation');
      const [claude, openai] = receipt.chain;
      const used = { inputTokens: 2000, outputTokens: 500 };
      const gemini = estimateTokenCostUsd(receipt, 2000, 500);
      assertEquals(claude.provider, 'anthropic');
      assertEquals(hostCostUsd('receipt_validation', claude, used, used), gemini);
      assertEquals(hostCostUsd('receipt_validation', openai, used, used), gemini);

      const groq = receipt.chain.find((s) => s.provider === 'groq')!;
      assertEquals(
        hostCostUsd('receipt_validation', groq, used, used),
        estimateTokenCostUsd(groq, 2000, 500)
      );

      const haiku = { inputUsdPer1M: 0.1, outputUsdPer1M: 0.5 };
      assertEquals(
        hostCostUsd('import_column_map', haiku, used, used),
        estimateTokenCostUsd(haiku, 2000, 500)
      );
    });
  }
);

Deno.test(
  'getModelConfig - an override cannot send complex turns to a provider with no eval',
  () => {
    const providers = (override: string) => {
      let ids: string[] = [];
      withEnv({ AI_CHAIN_OVERRIDE_DASHBOARD_ASSISTANT_COMPLEX: override }, () => {
        ids = getModelConfig('dashboard_assistant_complex').chain.map((s) => s.provider);
      });
      return ids;
    };
    assertEquals(providers('anthropic'), ['gemini_free', 'gemini_paid']);
    assertEquals(providers('openai,groq,opencode_go'), ['gemini_free', 'gemini_paid']);
    assertEquals(providers('anthropic,gemini_paid'), ['gemini_paid']);
  }
);

Deno.test('a strict override (evals) never brings back a provider it does not list', () => {
  const chainOf = (feature: AiFeature, override: string) => {
    let ids: string[] = [];
    withEnv(
      { AI_CHAIN_OVERRIDE_STRICT: '1', [`AI_CHAIN_OVERRIDE_${feature.toUpperCase()}`]: override },
      () => {
        ids = getModelConfig(feature).chain.map((s) => s.provider);
      }
    );
    return ids;
  };
  // Lenient, the Gemini tool-loop retry step stays in and an unusable override is ignored.
  assertEquals(chainOf('inbox_auto_reply', 'openai'), ['openai']);
  assertEquals(chainOf('dashboard_assistant_complex', 'openai'), []);
  assertEquals(chainOf('marketing_caption', 'nonsense'), []);
  // Without an override the switch changes nothing.
  withEnv({ AI_CHAIN_OVERRIDE_STRICT: '1' }, () => {
    assertEquals(getModelConfig('marketing_caption').chain.length > 1, true);
  });
});
