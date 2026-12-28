import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { AI_CHAIN_OVERRIDE_FEATURES } from '../../../scripts/dev/env-file-schemas.mjs';
import {
  AI_FEATURES,
  getModelConfig,
  GROQ_FALLBACK_MODEL,
  type AiFeature,
  type ChainStep,
} from './aiModelRouter.ts';

/** Fallback behaviour before provider chains (groqFallback / fallbackModel, Dec 20, 2026). */
const BEFORE_CHAINS: Record<AiFeature, { groq: boolean; toolLoopRetry?: string }> = {
  identity_extraction: { groq: true },
  receipt_validation: { groq: true },
  inbox_suggest: { groq: true, toolLoopRetry: 'gemini-3.5-flash-lite' },
  inbox_auto_reply: { groq: true, toolLoopRetry: 'gemini-3.5-flash-lite' },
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

Deno.test('getModelConfig - every chain keeps the order from before provider chains', () => {
  withEnv({}, () => {
    for (const feature of AI_FEATURES) {
      const config = getModelConfig(feature);
      const before = BEFORE_CHAINS[feature];
      const gemini = (model: string, input: number, output: number, toolLoopOnly?: true) =>
        (['gemini_free', 'gemini_paid'] as const).map((provider) => ({
          provider,
          model,
          inputUsdPer1M: input,
          outputUsdPer1M: output,
          timeoutMs: config.timeoutMs,
          ...(toolLoopOnly ? { toolLoopOnly } : {}),
        }));
      const expected: ChainStep[] = [
        ...gemini(config.model, config.inputUsdPer1M, config.outputUsdPer1M),
        ...(before.toolLoopRetry ? gemini(before.toolLoopRetry, 0.3, 2.5, true) : []),
        ...(before.groq
          ? [{ provider: 'groq' as const, ...GROQ_FALLBACK_MODEL, timeoutMs: config.timeoutMs }]
          : []),
      ];
      assertEquals(config.chain, expected, feature);
      assertEquals(config.deadlineMs, config.timeoutMs * 3, feature);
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
          ['gemini_free', 'gemini_paid', 'groq']
        );
      }
    );
  }
);

Deno.test('env schema keeps an AI_CHAIN_OVERRIDE key for every AI feature', () => {
  assertEquals([...AI_CHAIN_OVERRIDE_FEATURES].sort(), [...AI_FEATURES].sort());
});

Deno.test('no feature or fallback uses the retired gemini-2.5-flash (#744)', () => {
  for (const feature of AI_FEATURES) {
    const config = getModelConfig(feature);
    const models = [config.model, ...config.chain.map((step) => step.model)];
    assertEquals(models.includes('gemini-2.5-flash'), false, `${feature}: ${models.join(', ')}`);
  }
});
