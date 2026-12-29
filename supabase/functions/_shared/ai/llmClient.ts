/**
 * AI gateway — the single entry point for text / vision / JSON model calls.
 *
 *   caller (feature service) → llmClient → llmTransport → provider
 *
 * One call here does, in order: quota gate → response cache → the feature's provider chain
 * (chainRunner.ts: router models, per-step timeout, retries, key rotation, failover, deadline)
 * → schema validation (+ one repair retry) → usage + credits metering at the answering
 * provider's price, with trace fields (prompt id/version, latency, fallback, status) → one
 * structured log line without prompt or response bodies.
 *
 * Feature services own their prompts (versioned PromptRef), grounding and business rules; they
 * never build provider requests themselves. See docs/architecture/ai-platform.md.
 */

import { z } from 'zod';

import {
  estimateTokenCostUsd,
  getModelConfig,
  hostCostUsd,
  type AiFeature,
  type ChainStep,
} from '../aiModelRouter.ts';
import {
  computePromptFingerprint,
  getCachedAiResponse,
  setCachedAiResponse,
} from '../aiQuotaCache.ts';
import {
  assertOrgAndPropertyAiQuota,
  recordAiFailure,
  recordAiUsage,
  recordAiUsagePlatformOnly,
  type AiActorType,
  type AiCallTrace,
} from '../aiUsageService.ts';
import { runAfterResponse } from '../backgroundTask.ts';
import { logEvent } from '../requestLog.ts';
import { reportBreakerTrip } from './breakerReport.ts';
import { runChain } from './chainRunner.ts';
import { geminiTokenFloor, type TokenCount } from './geminiTokens.ts';
import {
  AiProviderError,
  anthropicMessages,
  chatCompletion,
  geminiModelPath,
  geminiRequest,
  type AiProvider,
  type TransportOptions,
} from './llmTransport.ts';
import {
  buildAnthropicBody,
  buildChatBody,
  buildGeminiBody,
  parseAnthropicResponse,
  parseChatResponse,
  parseGeminiResponse,
  type Completion,
  type LlmPart,
  type NeutralRequest,
} from './providerAdapters.ts';
import { assertNotRefused, isPolicyRejection } from './policyRefusal.ts';
import type { PromptRef } from './prompt.ts';
import { recordProviderSpend } from './providerBudget.ts';
import {
  acceptsMimeType,
  isProviderConfigured,
  providerKeys,
  providerVendor,
  type ProviderId,
} from './providers.ts';

export { AiProviderError } from './llmTransport.ts';
export type { LlmPart } from './providerAdapters.ts';

export type LlmBilling = {
  /** Null = no org context (usage is not recorded, quota is not checked). */
  organizationId: string | null | undefined;
  propertyId?: string | null;
  actorUserId?: string | null;
  actorType?: AiActorType;
  /**
   * credits (default): host-billed against org/property allowances.
   * platform: recorded as platform cost only (never reaches a host's balance).
   * none: not recorded (health probes).
   */
  mode?: 'credits' | 'platform' | 'none';
  /** The caller already ran assertOrgAndPropertyAiQuota (e.g. before building costly context). */
  quotaChecked?: boolean;
};

export type LlmRequest = {
  feature: AiFeature;
  prompt: PromptRef;
  system: string;
  user: string | LlmPart[];
  billing: LlmBilling;
  temperature?: number;
  maxOutputTokens?: number;
  /** Explicit Gemini model (e.g. tier-specific); defaults to the router's model for `feature`. */
  model?: string;
  timeoutMs?: number;
  /** Attempts per key for transient failures (default 2). Use 1 on latency-critical, fail-open paths. */
  attemptsPerKey?: number;
  signal?: AbortSignal;
  /** End the call when a provider refuses the prompt (`isPolicyRejection`): no other key or step
   * gets it, and the caller sees the refusal. By default a refusal is an empty answer. */
  stopOnRefusal?: boolean;
  /** Short-term response cache (aiQuotaCache). `shouldStore` lets callers cache only accepted output. */
  cache?: { extras?: Record<string, unknown>; shouldStore?: (text: string) => boolean };
  /** Gemini responseSchema (OpenAPI subset). Switches every provider to JSON mode. */
  jsonSchema?: Record<string, unknown>;
  requestId?: string;
};

/** What metering / logging needs to know about a call (text, JSON or tool calling). */
export type AiCallContext = Pick<LlmRequest, 'feature' | 'billing' | 'model'>;

export type LlmTextResult = {
  text: string;
  provider: AiProvider;
  model: string;
  inputTokens: number;
  outputTokens: number;
  creditsConsumed: number;
  latencyMs: number;
  cacheHit: boolean;
  fallbackUsed: boolean;
  /** Provider cost at the answering step's price (0 on a cache hit). */
  estimatedCostUsd: number;
};

export type LlmStructuredResult<T> = LlmTextResult & { data: T };

/** Model output failed JSON parsing or schema validation even after the repair retry. */
export class AiOutputValidationError extends Error {
  readonly issues: string[];
  constructor(message: string, issues: string[]) {
    super(message);
    this.name = 'AiOutputValidationError';
    this.issues = issues;
  }
}

function toParts(user: string | LlmPart[]): LlmPart[] {
  return typeof user === 'string' ? [{ text: user }] : user;
}

type RawCompletion = Completion & {
  provider: AiProvider;
  model: string;
  fallbackUsed: boolean;
};

/** Tokens of an answer that was refused before it was parsed: Claude's names, or OpenAI's. */
function reportedUsage(json: unknown): AiProviderError['usage'] {
  const usage = (json as { usage?: Record<string, unknown> } | null)?.usage;
  const inputTokens = Number(usage?.input_tokens ?? usage?.prompt_tokens ?? 0) || 0;
  const outputTokens = Number(usage?.output_tokens ?? usage?.completion_tokens ?? 0) || 0;
  return inputTokens > 0 || outputTokens > 0 ? { inputTokens, outputTokens } : null;
}

function callStep(
  step: ChainStep,
  neutral: NeutralRequest,
  { stopOnRefusal, ...rest }: TransportOptions & { sessionId?: string; stopOnRefusal?: boolean }
): Promise<Completion> {
  const { provider, model } = step;
  const keys = providerKeys(provider);
  const transport = stopOnRefusal ? { ...rest, stopOn: isPolicyRejection } : rest;
  const vendor = providerVendor(provider);
  const read =
    (parse: (json: unknown) => Completion) =>
    (json: unknown): Completion => {
      if (!stopOnRefusal) return parse(json);
      try {
        assertNotRefused(vendor, json);
        return parse(json);
      } catch (err) {
        // An answer nobody can read may have been a refusal.
        const failure =
          err instanceof AiProviderError
            ? err
            : new AiProviderError(vendor, 'empty_response', `${vendor} sent an unreadable answer`);
        failure.usage ??= reportedUsage(json);
        throw failure;
      }
    };
  switch (provider) {
    case 'gemini_free':
    case 'gemini_paid':
      return geminiRequest(geminiModelPath(model, 'generateContent'), buildGeminiBody(neutral), {
        ...transport,
        keys,
      }).then(read(parseGeminiResponse));
    case 'anthropic':
      return anthropicMessages(keys, buildAnthropicBody(model, neutral), transport).then(
        read(parseAnthropicResponse)
      );
    default:
      return chatCompletion(
        provider,
        keys,
        buildChatBody(provider, model, neutral),
        transport
      ).then(read((json) => parseChatResponse(provider, json)));
  }
}

/** Adds a failed step's reported tokens to its provider rollup, then rethrows the error. */
function meterFailedStep(step: ChainStep, err: unknown): never {
  if (err instanceof AiProviderError && err.usage) {
    const { inputTokens, outputTokens } = err.usage;
    // Not awaited: the next provider must not wait on the spend write.
    void runAfterResponse('ai-provider-spend', () =>
      recordProviderSpend(
        providerVendor(step.provider),
        estimateTokenCostUsd(step, inputTokens, outputTokens)
      )
    );
  }
  throw err;
}

async function callProviders(
  req: LlmRequest,
  parts: LlmPart[],
  requestId: string
): Promise<{ raw: RawCompletion; step: ChainStep }> {
  const config = getModelConfig(req.feature);
  const neutral: NeutralRequest = {
    system: req.system,
    parts,
    temperature: req.temperature ?? 0.2,
    maxOutputTokens: req.maxOutputTokens ?? config.defaultMaxOutputTokens,
    thinkingBudget: config.thinkingBudget,
    jsonSchema: req.jsonSchema,
  };
  const configured = config.chain
    .filter((step) => !step.toolLoopOnly && isProviderConfigured(step.provider))
    .map((step) =>
      req.model && step.provider.startsWith('gemini_') && step.model === config.model
        ? { ...step, model: req.model }
        : step
    );
  // A step skipped for this input (e.g. a PDF on OpenAI) still makes a later answer a fallback.
  const steps = configured.filter((step) =>
    parts.every((p) => 'text' in p || acceptsMimeType(step.provider, p.inlineData.mimeType))
  );
  const { organizationId, mode } = req.billing;
  const { value, step, fallbackUsed } = await runChain(
    steps,
    (step, ctx) =>
      callStep(step, neutral, {
        timeoutMs: req.timeoutMs ?? step.timeoutMs,
        signal: req.signal,
        attemptsPerKey: req.attemptsPerKey,
        deadlineAt: ctx.deadlineAt,
        sessionId: requestId,
        stopOnRefusal: req.stopOnRefusal,
      }).then(
        (completion) => ({ ...completion, model: step.model }),
        (err) => meterFailedStep(step, err)
      ),
    {
      deadlineMs: config.deadlineMs,
      pii: config.pii,
      stopOn: req.stopOnRefusal ? isPolicyRejection : undefined,
      onTrip:
        organizationId && mode !== 'none' ? (trip) => void reportBreakerTrip(trip) : undefined,
      notConfigured: () =>
        new AiProviderError(
          'gemini',
          'not_configured',
          'No AI provider is configured (GEMINI_API_KEY)'
        ),
    }
  );
  return {
    raw: {
      ...value,
      provider: providerVendor(step.provider),
      fallbackUsed: fallbackUsed || configured.indexOf(step) > 0,
    },
    step,
  };
}

/** @internal gateway helper (also used by llmTools.ts). */
export async function meter(
  req: AiCallContext,
  raw: Pick<RawCompletion, 'provider' | 'model' | 'inputTokens' | 'outputTokens'> & {
    /** The answering chain step, priced at its own rates; omitted by llmTools (feature price). */
    step?: ChainStep;
    /** Gemini's count for the same call, when another provider answered; caps the host charge. */
    geminiTokens?: TokenCount;
  },
  trace: AiCallTrace,
  cacheHit: boolean,
  cachedCostUsd?: number
): Promise<number> {
  const { organizationId, mode = 'credits' } = req.billing;
  const priced = raw.step ?? getModelConfig(req.feature);
  const estimatedCostUsd = cacheHit
    ? (cachedCostUsd ?? 0)
    : estimateTokenCostUsd(priced, raw.inputTokens, raw.outputTokens);
  if (!cacheHit) {
    await runAfterResponse('ai-provider-spend', () =>
      recordProviderSpend(raw.provider, estimatedCostUsd)
    );
  }
  if (!organizationId || mode === 'none') return 0;
  const usage = {
    organizationId,
    propertyId: req.billing.propertyId ?? null,
    feature: req.feature,
    provider: raw.provider,
    model: raw.model,
    inputTokens: raw.inputTokens,
    outputTokens: raw.outputTokens,
    estimatedCostUsd,
    creditCostUsd:
      cacheHit || !raw.geminiTokens
        ? undefined
        : hostCostUsd(req.feature, priced, raw, raw.geminiTokens),
    cacheHit,
    actorUserId: req.billing.actorUserId ?? null,
    actorType: req.billing.actorType,
    trace,
  };
  if (mode === 'platform') {
    await recordAiUsagePlatformOnly(usage);
    return 0;
  }
  const { creditsConsumed } = await recordAiUsage(usage);
  return creditsConsumed;
}

/** @internal gateway helper (also used by llmTools.ts). */
export function logCall(
  req: AiCallContext,
  trace: AiCallTrace,
  outcome: {
    status: 'success' | 'error';
    provider?: AiProvider;
    /** Chain provider that answered (e.g. gemini_free vs gemini_paid). */
    providerId?: ProviderId;
    model?: string;
    errorCode?: string;
    cacheHit?: boolean;
  }
) {
  logEvent(outcome.status === 'error' ? 'warn' : 'info', {
    fn: 'ai-gateway',
    requestId: trace.requestId ?? 'none',
    orgId: req.billing.organizationId ?? undefined,
    propertyId: req.billing.propertyId ?? undefined,
    event: `ai.${req.feature}.${outcome.status}`,
    durationMs: trace.latencyMs ?? undefined,
    meta: {
      promptId: trace.promptId,
      promptVersion: trace.promptVersion,
      provider: outcome.provider,
      providerId: outcome.providerId,
      model: outcome.model,
      fallbackUsed: trace.fallbackUsed ?? false,
      cacheHit: outcome.cacheHit ?? false,
      errorCode: outcome.errorCode,
    },
  });
}

/** Ops/eval switch: `AI_RESPONSE_CACHE_DISABLED=1` bypasses the response cache entirely. */
const responseCacheDisabled = () => Deno.env.get('AI_RESPONSE_CACHE_DISABLED') === '1';

/** @internal exported for tests. The chain is part of the key, so an override never serves a
 * cached answer from the previous providers. */
export function cacheKeyFor(req: LlmRequest, parts: LlmPart[]): Promise<string | null> {
  if (!req.cache || responseCacheDisabled()) return Promise.resolve(null);
  const config = getModelConfig(req.feature);
  return computePromptFingerprint({
    prompt: `${req.prompt.id}@${req.prompt.version}`,
    model: req.model ?? config.model,
    chain: config.chain
      .filter((step) => !step.toolLoopOnly)
      .map((step) => `${step.provider}:${step.model}`),
    system: req.system,
    parts,
    schema: req.jsonSchema ?? null,
    extras: req.cache.extras ?? null,
  }).catch(() => null);
}

/**
 * @internal gateway helper (also used by llmTools.ts). Logs + records a failed provider call
 * (zero cost, never counted against quotas); aborts are not recorded.
 */
export async function recordCallFailure(
  req: AiCallContext,
  trace: AiCallTrace,
  err: unknown
): Promise<void> {
  const errorCode = err instanceof AiProviderError ? err.code : 'unexpected';
  const provider = err instanceof AiProviderError ? err.provider : 'gemini';
  const { organizationId, mode = 'credits' } = req.billing;
  if (organizationId && mode !== 'none' && errorCode !== 'aborted') {
    await recordAiFailure({
      organizationId,
      propertyId: req.billing.propertyId ?? null,
      feature: req.feature,
      provider,
      model:
        (err instanceof AiProviderError ? err.model : null) ??
        req.model ??
        getModelConfig(req.feature).model,
      errorCode,
      actorUserId: req.billing.actorUserId ?? null,
      actorType: req.billing.actorType,
      trace,
    });
  }
  logCall(req, trace, { status: 'error', provider, errorCode });
}

/** Text (or JSON-mode) completion through the gateway. */
export async function generateText(req: LlmRequest): Promise<LlmTextResult> {
  const parts = toParts(req.user);
  const started = Date.now();
  const requestId = req.requestId ?? crypto.randomUUID();
  const trace: AiCallTrace = {
    promptId: req.prompt.id,
    promptVersion: req.prompt.version,
    requestId,
  };
  const { organizationId, mode = 'credits' } = req.billing;

  if (organizationId && mode === 'credits' && !req.billing.quotaChecked) {
    await assertOrgAndPropertyAiQuota(organizationId, req.billing.propertyId ?? null, req.feature);
  }

  const cacheKey = await cacheKeyFor(req, parts);
  if (cacheKey) {
    // The response cache is an optimization, never a dependency: read failures fall through.
    const cached = await getCachedAiResponse(req.feature, cacheKey).catch(() => null);
    if (cached) {
      trace.latencyMs = Date.now() - started;
      const raw: RawCompletion = {
        text: cached.responseText,
        provider: cached.provider,
        model: cached.model,
        inputTokens: cached.inputTokens,
        outputTokens: cached.outputTokens,
        fallbackUsed: false,
      };
      const creditsConsumed = await meter(req, raw, trace, true, 0);
      logCall(req, trace, {
        status: 'success',
        provider: raw.provider,
        model: raw.model,
        cacheHit: true,
      });
      return {
        ...raw,
        creditsConsumed,
        latencyMs: trace.latencyMs,
        cacheHit: true,
        estimatedCostUsd: 0,
      };
    }
  }

  let raw: RawCompletion;
  let step: ChainStep;
  try {
    ({ raw, step } = await callProviders(req, parts, requestId));
  } catch (err) {
    trace.latencyMs = Date.now() - started;
    await recordCallFailure(req, trace, err);
    throw err;
  }

  trace.latencyMs = Date.now() - started;
  trace.fallbackUsed = raw.fallbackUsed;
  const geminiTokens =
    raw.provider === 'gemini' ? undefined : geminiTokenFloor({ system: req.system, parts }, raw);
  const creditsConsumed = await meter(req, { ...raw, step, geminiTokens }, trace, false);

  if (cacheKey && (req.cache?.shouldStore?.(raw.text) ?? true)) {
    await setCachedAiResponse(req.feature, cacheKey, {
      provider: raw.provider,
      model: raw.model,
      responseText: raw.text,
      inputTokens: raw.inputTokens,
      outputTokens: raw.outputTokens,
      estimatedCostUsd: 0,
    }).catch((err) => console.warn('[ai-gateway] cache write failed (non-fatal):', err?.message));
  }

  logCall(req, trace, {
    status: 'success',
    provider: raw.provider,
    providerId: step.provider,
    model: raw.model,
  });
  return {
    ...raw,
    creditsConsumed,
    latencyMs: trace.latencyMs,
    cacheHit: false,
    estimatedCostUsd: estimateTokenCostUsd(step, raw.inputTokens, raw.outputTokens),
  };
}

/**
 * Tolerant JSON extraction: plain JSON, fenced ```json blocks, or the outermost {...}/[...] span.
 * Returns undefined when nothing parses.
 */
export function parseModelJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    /* fall through to span extraction */
  }
  for (const [open, close] of [
    ['{', '}'],
    ['[', ']'],
  ] as const) {
    const start = trimmed.indexOf(open);
    const end = trimmed.lastIndexOf(close);
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch {
        /* try next */
      }
    }
  }
  return undefined;
}

function describeIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 5).map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
}

/**
 * JSON-mode completion validated against a zod schema. On a parse/validation failure it retries
 * once with the validation issues appended (a "repair" turn); a second failure throws
 * AiOutputValidationError. Business rules stay in the caller, after this returns.
 */
export async function generateStructured<T>(
  req: LlmRequest & { schema: z.ZodType<T>; jsonSchema: Record<string, unknown> }
): Promise<LlmStructuredResult<T>> {
  const { schema, ...base } = req;
  const validate = (text: string): { ok: true; data: T } | { ok: false; issues: string[] } => {
    const json = parseModelJson(text);
    if (json === undefined) return { ok: false, issues: ['(root): response was not valid JSON'] };
    const parsed = schema.safeParse(json);
    return parsed.success
      ? { ok: true, data: parsed.data }
      : { ok: false, issues: describeIssues(parsed.error) };
  };

  const first = await generateText({
    ...base,
    cache: base.cache
      ? {
          ...base.cache,
          shouldStore: (text) => validate(text).ok && (base.cache?.shouldStore?.(text) ?? true),
        }
      : undefined,
  });
  const firstCheck = validate(first.text);
  if (firstCheck.ok) return { ...first, data: firstCheck.data };

  const repairParts: LlmPart[] = [
    ...toParts(base.user),
    {
      text:
        `Your previous reply did not match the required JSON schema:\n- ${firstCheck.issues.join('\n- ')}\n` +
        'Reply again with only the corrected JSON object.',
    },
  ];
  const second = await generateText({
    ...base,
    user: repairParts,
    cache: undefined,
    billing: { ...base.billing, quotaChecked: true },
  });
  const secondCheck = validate(second.text);
  const combined = {
    ...second,
    creditsConsumed: first.creditsConsumed + second.creditsConsumed,
    latencyMs: first.latencyMs + second.latencyMs,
    estimatedCostUsd: first.estimatedCostUsd + second.estimatedCostUsd,
  };
  if (secondCheck.ok) return { ...combined, data: secondCheck.data };

  logEvent('warn', {
    fn: 'ai-gateway',
    requestId: base.requestId ?? 'none',
    orgId: base.billing.organizationId ?? undefined,
    event: `ai.${base.feature}.invalid_output`,
    meta: {
      promptId: base.prompt.id,
      promptVersion: base.prompt.version,
      issues: secondCheck.issues,
    },
  });
  throw new AiOutputValidationError(
    `${base.feature}: model output failed schema validation`,
    secondCheck.issues
  );
}

export function isAiGatewayError(err: unknown): err is AiProviderError | AiOutputValidationError {
  return err instanceof AiProviderError || err instanceof AiOutputValidationError;
}
