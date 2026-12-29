/**
 * Central model routing for platform AI features — keeps Flash vs Flash-Lite tiering
 * in one place instead of hard-coded model strings per service.
 *
 * Tiering guidance:
 * - flash_lite: cheap, fast text-only tasks that do not need reasoning (classify, caption,
 *   simple map, text verify, polish).
 * - flash: vision, structured JSON with many fields, multi-step reasoning, safety-critical
 *   validation (receipts, IDs, booking summaries, templates, dashboard assistant).
 * - live: native audio (voice receptionist).
 */

import type { TokenCount } from './ai/geminiTokens.ts';
import { allowsPii, isProviderConfigured, isProviderId, type ProviderId } from './ai/providers.ts';
import { GEMINI_LIVE_MODEL } from './geminiLiveEphemeral.ts';

export const AI_FEATURES = [
  'receipt_validation',
  'inbox_suggest',
  'inbox_auto_reply',
  'marketing_caption',
  'marketing_template',
  'marketing_image_prompt_enhance',
  'marketing_video_prompt_enhance',
  'import_column_map',
  'voice_polish',
  'ai_integration_verify',
  'booking_ai_summary_guests',
  'booking_ai_summary_pets',
  'booking_ai_summary_pricing',
  'voice_receptionist',
  'dashboard_assistant',
  'dashboard_assistant_complex',
  'smart_pricing',
  'marketing_plan_brief',
  'host_analytics',
  'review_draft',
  'marketing_image_generate',
  'marketing_video_generate',
  'marketing_trends_classify',
  'marketing_video_captions',
  'identity_extraction',
] as const;

export type AiFeature = (typeof AI_FEATURES)[number];

export type AiModelTier = 'flash_lite' | 'flash' | 'live';

export type AiModelConfig = {
  model: string;
  tier: AiModelTier;
  /** USD per 1M input tokens (text/image; audio uses separate rates for Live). */
  inputUsdPer1M: number;
  /** USD per 1M output tokens. */
  outputUsdPer1M: number;
  /** Default max output tokens for this feature. */
  defaultMaxOutputTokens: number;
  /** Whether thinking tokens should be budgeted for this task. */
  thinkingBudget: number;
  /** Per-attempt provider timeout (llmTransport). */
  timeoutMs: number;
  /** Providers to try in order (llmClient runs the chain); see `ChainStep`. */
  chain: ChainStep[];
  /** Total time budget for one call across every step of the chain. */
  deadlineMs: number;
  /**
   * Prompts carry guest personal data (messages, reviews, IDs, receipts, imported rows). The
   * chain drops every provider with `piiAllowed: false`, even under AI_CHAIN_OVERRIDE.
   */
  pii: boolean;
};

/** One provider + model a feature may call, priced at that provider's own rates. */
export type ChainStep = {
  provider: ProviderId;
  model: string;
  inputUsdPer1M: number;
  outputUsdPer1M: number;
  timeoutMs: number;
  /**
   * Only the tool loop (llmTools.ts) uses this step: a second Gemini model after the primary
   * one fails (chainRunner.ts decides when to move on). generateText skips it.
   */
  toolLoopOnly?: boolean;
};

type ModelPrice = { model: string; inputUsdPer1M: number; outputUsdPer1M: number };
type FeatureSpec = Omit<AiModelConfig, 'chain' | 'deadlineMs'> & { chain: ChainRecipe };
type ChainRecipe = (primary: Omit<FeatureSpec, 'chain'>) => ChainStep[];

/**
 * Groq fallback model (OpenAI-compatible API; text + vision). Priced separately so fallback
 * calls are billed at Groq rates, not the Gemini feature rates.
 */
export const GROQ_FALLBACK_MODEL = {
  model: 'meta-llama/llama-4-scout-17b-16e-instruct',
  inputUsdPer1M: 0.11,
  outputUsdPer1M: 0.34,
} as const;

const GEMINI_2_5_FLASH: ModelPrice = {
  model: 'gemini-2.5-flash',
  inputUsdPer1M: 0.3,
  outputUsdPer1M: 2.5,
};

/**
 * The Gemini step: the free key pool (GEMINI_API_KEYS) first, then the paid key (GEMINI_API_KEY).
 * Free first keeps today's key choice, where GEMINI_API_KEYS wins when both are set. Credits-first
 * chains reverse it: the paid key, then the free pool as the last Gemini stop.
 */
function geminiSteps(
  { model, inputUsdPer1M, outputUsdPer1M }: ModelPrice,
  timeoutMs: number,
  extra: Pick<ChainStep, 'toolLoopOnly'> = {}
): ChainStep[] {
  return (['gemini_free', 'gemini_paid'] as const).map((provider) => ({
    provider,
    model,
    inputUsdPer1M,
    outputUsdPer1M,
    timeoutMs,
    ...extra,
  }));
}

const GEMINI_ONLY: ChainRecipe = (primary) => geminiSteps(primary, primary.timeoutMs);

const GEMINI_THEN_GROQ: ChainRecipe = (primary) => [
  ...geminiSteps(primary, primary.timeoutMs),
  { provider: 'groq', ...GROQ_FALLBACK_MODEL, timeoutMs: primary.timeoutMs },
];

function withToolLoopRetry(retry: ModelPrice, recipe: ChainRecipe): ChainRecipe {
  return (primary) => {
    const steps = recipe(primary);
    if (retry.model === primary.model) return steps;
    const at = steps.findIndex((s) => !s.provider.startsWith('gemini_'));
    const retrySteps = geminiSteps(retry, primary.timeoutMs, { toolLoopOnly: true });
    return at < 0
      ? [...steps, ...retrySteps]
      : [...steps.slice(0, at), ...retrySteps, ...steps.slice(at)];
  };
}

/**
 * Claude and OpenAI at the feature's tier, in the order its live evals chose, before Gemini: their
 * monthly API credits expire unused. Then the paid Gemini key, the free pool and Groq. OpenCode Go
 * joins only after its own eval. A provider without its key drops out at call time.
 */
function creditsFirst(credits: readonly ProviderId[], { groq = true } = {}): ChainRecipe {
  return (primary) => {
    const [free, paid] = geminiSteps(primary, primary.timeoutMs);
    return [
      ...credits.flatMap((id) => tierStep(id, primary)),
      paid,
      free,
      ...(groq ? tierStep('groq', primary) : []),
    ];
  };
}

const CREDITS_FIRST = creditsFirst(['anthropic', 'openai']);
const OPENAI_FIRST = creditsFirst(['openai', 'anthropic']);
const OPENAI_FIRST_NO_GROQ = creditsFirst(['openai', 'anthropic'], { groq: false });
/** Claude and OpenAI answer only when Gemini fails; Claude first needs its own eval (#1038). */
const ASSISTANT_CHAIN: ChainRecipe = (primary) => [
  ...geminiSteps(primary, primary.timeoutMs),
  ...tierStep('anthropic', primary),
  ...tierStep('openai', primary),
];

/** Room for a retried primary attempt plus one fallback attempt. */
const DEADLINE_ATTEMPTS = 3;

/**
 * Models a chain override uses for a provider the feature's own chain does not list. Prices are
 * USD per 1M tokens, checked Dec 20, 2026: Anthropic platform.claude.com/docs/en/about-claude/pricing
 * (Haiku 5.5 rate for prompts up to 100k tokens), OpenAI developers.openai.com/api/docs/pricing
 * (standard tier). OpenCode Go is a flat monthly plan with no per-token price, and its model list
 * changes often, so its model comes from OPENCODE_GO_MODEL.
 */
const PROVIDER_TIER_MODELS: Partial<
  Record<ProviderId, Record<'flash_lite' | 'flash', ModelPrice>>
> = {
  anthropic: {
    flash_lite: { model: 'claude-haiku-5-5', inputUsdPer1M: 0.1, outputUsdPer1M: 0.5 },
    flash: { model: 'claude-sonnet-5-5', inputUsdPer1M: 2, outputUsdPer1M: 10 },
  },
  openai: {
    flash_lite: { model: 'gpt-5.4-nano', inputUsdPer1M: 0.2, outputUsdPer1M: 1.25 },
    flash: { model: 'gpt-5.4-mini', inputUsdPer1M: 0.75, outputUsdPer1M: 4.5 },
  },
  groq: { flash_lite: GROQ_FALLBACK_MODEL, flash: GROQ_FALLBACK_MODEL },
};

/** Voice-preview TTS models, tried in order (not host-billed; see geminiLiveVoicePreview.ts). */
export const GEMINI_TTS_PREVIEW_MODELS = [
  'gemini-2.5-flash-preview-tts',
  'gemini-3.1-flash-tts-preview',
  'gemini-2.5-pro-preview-tts',
] as const;

/** Authoritative feature → model map. */
const FEATURE_MODELS: Record<AiFeature, FeatureSpec> = {
  identity_extraction: {
    // Vision read of an ID plus an advisory face comparison. Same tier as the receipt /
    // ID checks, but a larger output budget because it returns structured fields.
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 768,
    thinkingBudget: 0,
    timeoutMs: 60000,
    pii: true,
    chain: GEMINI_THEN_GROQ,
  },
  receipt_validation: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: CREDITS_FIRST,
  },
  inbox_suggest: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 25000,
    pii: true,
    chain: withToolLoopRetry(GEMINI_2_5_FLASH, GEMINI_THEN_GROQ),
  },
  inbox_auto_reply: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 25000,
    pii: true,
    chain: withToolLoopRetry(GEMINI_2_5_FLASH, GEMINI_THEN_GROQ),
  },
  marketing_caption: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 256,
    thinkingBudget: 0,
    timeoutMs: 20000,
    pii: false,
    chain: GEMINI_THEN_GROQ,
  },
  marketing_template: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 1024,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: false,
    chain: GEMINI_THEN_GROQ,
  },
  // Rewrites the host's short Generate-tab prompt into a full scene description
  // before it reaches the image model — see marketingImagePromptBuilder.ts. Billed
  // as platform cost, not host credits (see the quality-hardening plan, "Decision 2");
  // recordAiUsage is still called so spend stays visible in the AI usage dashboards.
  marketing_image_prompt_enhance: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 8000,
    pii: false,
    chain: GEMINI_ONLY,
  },
  // Writes the Veo shot description, looking at the start-frame photo when there is one —
  // see marketingVideoPromptBuilder.ts. Platform cost, same as the image enhancement.
  marketing_video_prompt_enhance: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 10000,
    pii: false,
    chain: GEMINI_ONLY,
  },
  import_column_map: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 1024,
    thinkingBudget: 0,
    timeoutMs: 18000,
    pii: true,
    chain: CREDITS_FIRST,
  },
  voice_polish: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 20000,
    pii: true,
    chain: GEMINI_ONLY,
  },
  ai_integration_verify: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 16,
    thinkingBudget: 0,
    timeoutMs: 10000,
    pii: false,
    chain: GEMINI_ONLY,
  },
  booking_ai_summary_guests: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: creditsFirst(['openai']),
  },
  booking_ai_summary_pets: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: OPENAI_FIRST,
  },
  booking_ai_summary_pricing: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 512,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: OPENAI_FIRST,
  },
  voice_receptionist: {
    model: GEMINI_LIVE_MODEL,
    tier: 'live',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 1024,
    thinkingBudget: 0,
    timeoutMs: 15000,
    pii: true,
    chain: GEMINI_ONLY,
  },
  dashboard_assistant: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 2048,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: ASSISTANT_CHAIN,
  },
  // Picked once at turn start by modelPolicy.ts for a complex multi-intent / write turn — same
  // Flash model, with real reasoning headroom (thinking budget + higher output cap) instead of an
  // unproven new model tier. See docs/workflow/in-progress/agentic-ai-assistants.md Phase 2.
  dashboard_assistant_complex: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 4096,
    thinkingBudget: 2048,
    timeoutMs: 45000,
    pii: true,
    chain: ASSISTANT_CHAIN,
  },
  smart_pricing: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 768,
    thinkingBudget: 0,
    timeoutMs: 30000,
    pii: false,
    chain: OPENAI_FIRST_NO_GROQ,
  },
  host_analytics: {
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 1024,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: true,
    chain: creditsFirst(['openai'], { groq: false }),
  },
  review_draft: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 256,
    thinkingBudget: 0,
    timeoutMs: 20000,
    pii: true,
    chain: GEMINI_THEN_GROQ,
  },
  // Media generation is priced from MARKETING_IMAGE_MODELS / MARKETING_VIDEO_MODELS
  // below, not from these rows. They exist so getModelConfig() and the kill-switch
  // allowlist resolve for every AiFeature; callers always pass an explicit
  // estimatedCostUsd to recordAiUsage.
  marketing_image_generate: {
    model: 'gemini-3.1-flash-image',
    tier: 'flash',
    inputUsdPer1M: 0.5,
    outputUsdPer1M: 60,
    defaultMaxOutputTokens: 8192,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: false,
    chain: GEMINI_ONLY,
  },
  marketing_plan_brief: {
    // Credits are derived, not hand-priced: recordAiUsage divides the measured token cost by
    // the platform credit unit (default $0.001). A plan brief is roughly 2k in / 1k out, so
    // about 3 credits per generation. Same text tier as smart_pricing.
    model: 'gemini-2.5-flash',
    tier: 'flash',
    inputUsdPer1M: 0.3,
    outputUsdPer1M: 2.5,
    defaultMaxOutputTokens: 2048,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: false,
    chain: GEMINI_THEN_GROQ,
  },
  marketing_video_generate: {
    model: 'veo-3.1-fast-generate-preview',
    tier: 'flash',
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
    defaultMaxOutputTokens: 0,
    thinkingBudget: 0,
    timeoutMs: 30000,
    pii: false,
    chain: GEMINI_ONLY,
  },
  // Daily Marketing Trends classify pass: one ungrounded call a day over the
  // candidate feed. Platform cost, never a host credit (the job has no org).
  // The Groq fallback keeps the list publishing when Gemini is out of quota.
  marketing_trends_classify: {
    model: 'gemini-3.1-flash-lite',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 1.5,
    defaultMaxOutputTokens: 8192,
    thinkingBudget: 0,
    timeoutMs: 45000,
    pii: false,
    chain: GEMINI_THEN_GROQ,
  },
  // Speech to text for Videos auto captions (Groq Whisper, word timestamps). Priced per hour of
  // audio, not per token: callers pass `estimatedCostUsd` and `durationSeconds` to
  // recordAiUsage, so the token rates below are unused.
  marketing_video_captions: {
    model: 'whisper-large-v3-turbo',
    tier: 'flash_lite',
    inputUsdPer1M: 0,
    outputUsdPer1M: 0,
    defaultMaxOutputTokens: 0,
    thinkingBudget: 0,
    timeoutMs: 60000,
    pii: true,
    chain: GEMINI_ONLY,
  },
};

/**
 * Optional local/dev override: `GEMINI_MODEL_OVERRIDE_<FEATURE>` (e.g.
 * `GEMINI_MODEL_OVERRIDE_DASHBOARD_ASSISTANT=gemini-3.5-flash-lite`) or a global
 * `GEMINI_MODEL_OVERRIDE`. Used when free-tier quota is exhausted on the default model.
 * Does not change pricing metadata — only the model id sent to Gemini.
 *
 * `AI_CHAIN_OVERRIDE_<FEATURE>=anthropic,gemini_free` replaces the feature's chain with those
 * providers in that order (local testing of one provider, or an emergency switch). A provider the
 * chain does not list uses its tier model from PROVIDER_TIER_MODELS; unknown ids are ignored.
 * The tool loop follows it in evals only (`toolLoopConfig` in llmTools.ts).
 * With no usable step it is ignored, except in an eval (`isStrictChainOverride`): then the chain is
 * empty and the call fails, so a run never scores a provider it did not ask for.
 */
export function getModelConfig(feature: AiFeature, { chainOverride = true } = {}): AiModelConfig {
  const { chain: recipe, ...base } = FEATURE_MODELS[feature];
  const featureKey = `GEMINI_MODEL_OVERRIDE_${feature.toUpperCase()}`;
  const override = env(featureKey) || env('GEMINI_MODEL_OVERRIDE');
  const model = override ?? base.model;
  const allowed = (steps: ChainStep[]) =>
    steps.filter((step) => !base.pii || allowsPii(step.provider));
  const chain = allowed(recipe({ ...base, model }));
  const strict = isStrictChainOverride(feature);
  const overridden = chainOverride
    ? allowed(applyChainOverride(feature, { ...base, model }, chain))
    : chain;
  return {
    ...base,
    model,
    chain: strict || overridden.some((step) => !step.toolLoopOnly) ? overridden : chain,
    deadlineMs: base.timeoutMs * DEADLINE_ATTEMPTS,
  };
}

/** True when a step of the `ai_integration_verify` chain has a key, i.e. the probe can run. */
export function isAiVerifyChainConfigured(): boolean {
  return getModelConfig('ai_integration_verify').chain.some((step) =>
    isProviderConfigured(step.provider)
  );
}

function env(name: string): string | undefined {
  return (typeof Deno !== 'undefined' ? Deno.env.get(name) : undefined)?.trim() || undefined;
}

let evalOverrides = false;

/** Live evals and tests only: a chain override is strict and also reaches the tool loop. A call, not
 * an env var, so no setting on a deployed project can turn it on. */
export function enforceChainOverrides(on: boolean): void {
  evalOverrides = on;
}

/** True in a live eval when this feature has an override. */
export function isStrictChainOverride(feature: AiFeature): boolean {
  return evalOverrides && Boolean(env(`AI_CHAIN_OVERRIDE_${feature.toUpperCase()}`));
}

function applyChainOverride(
  feature: AiFeature,
  primary: Omit<FeatureSpec, 'chain'>,
  chain: ChainStep[]
): ChainStep[] {
  const raw = env(`AI_CHAIN_OVERRIDE_${feature.toUpperCase()}`);
  if (!raw || primary.tier === 'live') return chain;
  const steps = raw
    .split(',')
    .map((id) => id.trim())
    .filter(isProviderId)
    .flatMap((id) => {
      const own = chain.filter((s) => s.provider === id && !s.toolLoopOnly);
      return own.length > 0 ? own : tierStep(id, primary);
    });
  if (isStrictChainOverride(feature)) return steps;
  return steps.length > 0 ? [...steps, ...chain.filter((s) => s.toolLoopOnly)] : chain;
}

function tierStep(id: ProviderId, primary: Omit<FeatureSpec, 'chain'>): ChainStep[] {
  const tier = primary.tier === 'flash_lite' ? 'flash_lite' : 'flash';
  const { timeoutMs } = primary;
  if (id === 'opencode_go') {
    const model = env('OPENCODE_GO_MODEL');
    return model ? [{ provider: id, model, inputUsdPer1M: 0, outputUsdPer1M: 0, timeoutMs }] : [];
  }
  const models = PROVIDER_TIER_MODELS[id];
  return models ? [{ provider: id, ...models[tier], timeoutMs }] : [];
}

export function estimateTokenCostUsd(
  config: Pick<AiModelConfig, 'inputUsdPer1M' | 'outputUsdPer1M'>,
  inputTokens: number,
  outputTokens: number
): number {
  const input = (inputTokens / 1_000_000) * config.inputUsdPer1M;
  const output = (outputTokens / 1_000_000) * config.outputUsdPer1M;
  return Math.round((input + output) * 1_000_000) / 1_000_000;
}

/**
 * The cost a host's credits are charged for an answer from another provider: that step's cost,
 * capped at what the feature's own Gemini model would have cost for the same call (`gemini` is
 * `geminiTokenFloor`). Moving a feature to Claude or OpenAI first never raises what hosts pay;
 * the platform absorbs the difference (#787, #935). The real cost is still recorded.
 */
export function hostCostUsd(
  feature: AiFeature,
  step: Pick<ChainStep, 'inputUsdPer1M' | 'outputUsdPer1M'>,
  used: TokenCount,
  gemini: TokenCount
): number {
  return Math.min(
    estimateTokenCostUsd(step, used.inputTokens, used.outputTokens),
    estimateTokenCostUsd(getModelConfig(feature), gemini.inputTokens, gemini.outputTokens)
  );
}

export function isValidAiFeature(value: string): value is AiFeature {
  return (AI_FEATURES as readonly string[]).includes(value);
}

/* ── Marketing Studio media generation ──────────────────────────────────────
 *
 * Model ids and prices for the Generate tab live here, next to every other
 * model fact, rather than in ai_platform_global_settings: there are 3 tiers x
 * 2 resolutions of Veo pricing, which a single settings column cannot express
 * (voice_receptionist_cost_per_minute_usd works because voice has one scalar).
 *
 * Swapping a provider means rewriting one generation module plus one of these
 * tables. Prices are USD, verified against Google's published rates.
 */

export type MarketingGenerationTier = 'draft' | 'standard' | 'premium';

export type AiImageModelConfig = Omit<AiModelConfig, 'chain' | 'deadlineMs' | 'pii'> & {
  /** Total reference images the model accepts in one request. */
  maxReferenceImages: number;
  allowedSizes: readonly string[];
  allowedAspectRatios: readonly string[];
};

export type AiVideoModelConfig = {
  model: string;
  usdPerSecondByResolution: Record<'720p' | '1080p', number>;
  /** Start-frame photos (Veo `image`). Asset `referenceImages` are not used: Lite rejects them. */
  maxStartFrames: number;
  allowedDurations: readonly number[];
  allowedAspectRatios: readonly string[];
  allowedResolutions: readonly string[];
};

const IMAGE_ASPECT_RATIOS = [
  '1:1',
  '3:2',
  '2:3',
  '3:4',
  '4:3',
  '4:5',
  '5:4',
  '9:16',
  '16:9',
  '21:9',
] as const;

export const MARKETING_IMAGE_MODELS: Record<MarketingGenerationTier, AiImageModelConfig> = {
  draft: {
    model: 'gemini-3.1-flash-lite-image',
    tier: 'flash_lite',
    inputUsdPer1M: 0.25,
    outputUsdPer1M: 30,
    defaultMaxOutputTokens: 8192,
    thinkingBudget: 0,
    timeoutMs: 45000,
    maxReferenceImages: 14,
    allowedSizes: ['1K'],
    allowedAspectRatios: IMAGE_ASPECT_RATIOS,
  },
  standard: {
    model: 'gemini-3.1-flash-image',
    tier: 'flash',
    inputUsdPer1M: 0.5,
    outputUsdPer1M: 60,
    defaultMaxOutputTokens: 8192,
    thinkingBudget: 0,
    timeoutMs: 45000,
    maxReferenceImages: 10,
    allowedSizes: ['512px', '1K', '2K', '4K'],
    allowedAspectRatios: IMAGE_ASPECT_RATIOS,
  },
  premium: {
    model: 'gemini-3-pro-image',
    tier: 'flash',
    inputUsdPer1M: 2,
    outputUsdPer1M: 120,
    defaultMaxOutputTokens: 8192,
    thinkingBudget: 0,
    timeoutMs: 45000,
    maxReferenceImages: 6,
    allowedSizes: ['512px', '1K', '2K', '4K'],
    allowedAspectRatios: IMAGE_ASPECT_RATIOS,
  },
};

/**
 * Prices per Google's Gemini API pricing page (2026-10). 4k is not offered: Meta
 * re-encodes Reels to 1080 wide, so 4k costs more and posts the same.
 * 8s only: Veo requires 8s for 1080p, and 6s saved little while cutting Reel length.
 */
export const MARKETING_VIDEO_MODELS: Record<MarketingGenerationTier, AiVideoModelConfig> = {
  draft: {
    model: 'veo-3.1-lite-generate-preview',
    usdPerSecondByResolution: { '720p': 0.05, '1080p': 0.08 },
    maxStartFrames: 1,
    allowedDurations: [8],
    allowedAspectRatios: ['16:9', '9:16'],
    allowedResolutions: ['720p'],
  },
  standard: {
    model: 'veo-3.1-fast-generate-preview',
    usdPerSecondByResolution: { '720p': 0.1, '1080p': 0.12 },
    maxStartFrames: 1,
    allowedDurations: [8],
    allowedAspectRatios: ['16:9', '9:16'],
    allowedResolutions: ['720p', '1080p'],
  },
  premium: {
    model: 'veo-3.1-generate-preview',
    usdPerSecondByResolution: { '720p': 0.4, '1080p': 0.4 },
    maxStartFrames: 1,
    allowedDurations: [8],
    allowedAspectRatios: ['16:9', '9:16'],
    allowedResolutions: ['720p', '1080p'],
  },
};

export function getMarketingImageModel(tier: MarketingGenerationTier): AiImageModelConfig {
  const base = MARKETING_IMAGE_MODELS[tier];
  const override = (
    typeof Deno !== 'undefined'
      ? Deno.env.get(`GEMINI_MODEL_OVERRIDE_MARKETING_IMAGE_${tier.toUpperCase()}`)
      : undefined
  )?.trim();
  return override ? { ...base, model: override } : base;
}

export function getMarketingVideoModel(tier: MarketingGenerationTier): AiVideoModelConfig {
  const base = MARKETING_VIDEO_MODELS[tier];
  const override = (
    typeof Deno !== 'undefined'
      ? Deno.env.get(`GEMINI_MODEL_OVERRIDE_MARKETING_VIDEO_${tier.toUpperCase()}`)
      : undefined
  )?.trim();
  return override ? { ...base, model: override } : base;
}

export function estimateVideoCostUsd(
  config: AiVideoModelConfig,
  resolution: '720p' | '1080p',
  durationSeconds: number
): number {
  const perSecond = config.usdPerSecondByResolution[resolution];
  return Math.round(perSecond * durationSeconds * 1_000_000) / 1_000_000;
}
