/**
 * Tool-calling (function-calling) through the AI gateway: the dashboard assistant's agent loop
 * and the guest receptionist. Shares quota, metering, failure logging, caching and tracing with
 * llmClient.ts, and runs the feature's provider chain (chainRunner.ts) on every round. History
 * stays in Gemini's shape; toolAdapters.ts translates it for Claude and OpenAI-compatible chat.
 * The model only *proposes* calls: the server-side tool registry decides what exists, validates
 * arguments and enforces authorization.
 */

import type { z } from 'zod';

import { extractGeminiText, extractGeminiUsage } from '../aiGeminiKeys.ts';
import {
  getModelConfig,
  isStrictChainOverride,
  type AiFeature,
  type ChainStep,
} from '../aiModelRouter.ts';
import {
  computePromptFingerprint,
  getCachedAiResponse,
  setCachedAiResponse,
} from '../aiQuotaCache.ts';
import { assertOrgAndPropertyAiQuota, type AiCallTrace } from '../aiUsageService.ts';
import { reportBreakerTrip } from './breakerReport.ts';
import { runChain, type ChainResult } from './chainRunner.ts';
import { geminiToolTokenFloor } from './geminiTokens.ts';
import {
  logCall,
  meter,
  meterFailedStep,
  recordCallFailure,
  responseCacheDisabled,
  type LlmBilling,
} from './llmClient.ts';
import {
  AiProviderError,
  anthropicMessages,
  chatCompletion,
  geminiModelPath,
  geminiRequest,
  type AiProvider,
} from './llmTransport.ts';
import type { PromptRef } from './prompt.ts';
import { emptyResponse } from './providerAdapters.ts';
import {
  acceptsMimeType,
  isProviderConfigured,
  providerKeys,
  providerVendor,
} from './providers.ts';
import {
  answerUsage,
  buildAnthropicToolBody,
  buildChatToolBody,
  MISSING_THOUGHT_SIGNATURE_PLACEHOLDER,
  parseAnthropicToolResponse,
  parseChatToolResponse,
  type ToolTurn,
  type ToolTurnRequest,
} from './toolAdapters.ts';

export type ToolDeclaration = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type GeminiContentPart =
  | { text: string; thought?: boolean; thoughtSignature?: string }
  | { functionCall: { name: string; args: Record<string, unknown> }; thoughtSignature?: string }
  | {
      functionResponse: { name: string; response: Record<string, unknown> };
      thoughtSignature?: string;
    }
  | { inlineData: { mimeType: string; data: string }; thoughtSignature?: string };

export type GeminiContent = { role: 'user' | 'model'; parts: GeminiContentPart[] };

export type LlmToolRequest = {
  feature: AiFeature;
  prompt: PromptRef;
  system: string;
  /** Single user turn (ignored when `history` is set). */
  user?: string;
  /** Full multi-round history (user / model function calls / function responses). */
  history?: GeminiContent[];
  tools?: ToolDeclaration[];
  toolMode?: 'auto' | 'any' | 'none';
  billing: LlmBilling;
  temperature?: number;
  maxOutputTokens?: number;
  timeoutMs?: number;
  /** Caps the feature's chain deadline, e.g. to the time left in an agent turn. */
  deadlineMs?: number;
  signal?: AbortSignal;
  /** Cache only single-turn calls; multi-round history changes every round. */
  cache?: { extras?: Record<string, unknown> };
  requestId?: string;
};

export type LlmToolResult = {
  toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>;
  text: string | null;
  /** Credits this call consumed — 0 on a cache hit. Loops should sum this per turn. */
  creditsConsumed: number;
  /**
   * Raw model `content.parts` (incl. `thoughtSignature`). Echo verbatim into the next round's
   * history — never rebuild functionCall parts.
   */
  modelParts?: GeminiContentPart[];
  latencyMs: number;
  model: string;
  provider: AiProvider;
};

function buildToolRequestBody(
  req: LlmToolRequest,
  thinkingBudget: number,
  maxOutputTokens: number
) {
  const generationConfig: Record<string, unknown> = {
    temperature: req.temperature ?? 0,
    maxOutputTokens: req.maxOutputTokens ?? maxOutputTokens,
  };
  // Some Gemini models reject thinkingBudget: 0 in tool mode — only send a non-zero budget.
  if (thinkingBudget !== 0) generationConfig.thinkingConfig = { thinkingBudget };

  const contents =
    req.history && req.history.length > 0
      ? req.history
      : [{ role: 'user' as const, parts: [{ text: req.user ?? '' }] }];

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: req.system }] },
    contents,
    generationConfig,
  };
  if (req.tools?.length) {
    body.tools = req.tools.map((t) => ({
      functionDeclarations: [
        { name: t.name, description: t.description, parameters: t.parameters },
      ],
    }));
    if (req.toolMode === 'any') body.toolConfig = { functionCallingConfig: { mode: 'ANY' } };
    else if (req.toolMode === 'none') body.toolConfig = { functionCallingConfig: { mode: 'NONE' } };
  }
  return body;
}

function parseToolCalls(json: unknown): LlmToolResult['toolCalls'] {
  const candidates =
    (json as { candidates?: Array<{ content?: { parts?: unknown[] } }> }).candidates ?? [];
  const calls: LlmToolResult['toolCalls'] = [];
  for (const candidate of candidates) {
    for (const part of (candidate.content?.parts ?? []) as Array<{
      functionCall?: { name?: string; args?: Record<string, unknown> };
    }>) {
      if (part.functionCall?.name) {
        calls.push({ name: part.functionCall.name, arguments: part.functionCall.args ?? {} });
      }
    }
  }
  return calls;
}

/** Preserve thoughtSignature / thought_signature on model parts for multi-round tool loops. */
function parseModelParts(json: unknown): GeminiContentPart[] {
  const candidates =
    (json as { candidates?: Array<{ content?: { parts?: unknown[] } }> }).candidates ?? [];
  const rawParts = (candidates[0]?.content?.parts ?? []) as Array<Record<string, unknown>>;

  // Gemini requires a signature on the first functionCall of a round and refuses the next round
  // without it. It signs that part itself, but a round can come back unsigned (seen live on
  // gemini-2.5-flash), and only then does the first call get Google's skip-validation value.
  // Later calls stay as they came.
  let firstCall = true;
  const out: GeminiContentPart[] = [];
  for (const part of rawParts) {
    const signature =
      (typeof part.thoughtSignature === 'string' && part.thoughtSignature) ||
      (typeof part.thought_signature === 'string' && part.thought_signature) ||
      undefined;
    if (part.functionCall && typeof part.functionCall === 'object') {
      const fc = part.functionCall as { name?: string; args?: Record<string, unknown> };
      const sent = signature ?? (firstCall ? MISSING_THOUGHT_SIGNATURE_PLACEHOLDER : undefined);
      if (!fc.name) continue;
      firstCall = false;
      out.push({
        functionCall: { name: fc.name, args: fc.args ?? {} },
        ...(sent ? { thoughtSignature: sent } : {}),
      });
    } else if (typeof part.text === 'string') {
      out.push({
        text: part.text,
        ...(part.thought === true ? { thought: true } : {}),
        ...(signature ? { thoughtSignature: signature } : {}),
      });
    } else if (part.inlineData && typeof part.inlineData === 'object') {
      const data = part.inlineData as { mimeType?: string; data?: string };
      if (data.mimeType && data.data) {
        out.push({
          inlineData: { mimeType: data.mimeType, data: data.data },
          ...(signature ? { thoughtSignature: signature } : {}),
        });
      }
    }
  }
  return out;
}

function geminiTurn(json: unknown): ToolTurn {
  return {
    toolCalls: parseToolCalls(json),
    text: extractGeminiText(json),
    modelParts: parseModelParts(json),
    ...extractGeminiUsage(json),
  };
}

function toolTurnRequest(req: LlmToolRequest, maxOutputTokens: number): ToolTurnRequest {
  return {
    system: req.system,
    history:
      req.history && req.history.length > 0
        ? req.history
        : [{ role: 'user', parts: [{ text: req.user ?? '' }] }],
    tools: req.tools ?? [],
    toolMode: req.toolMode ?? 'auto',
    temperature: req.temperature ?? 0,
    maxOutputTokens: req.maxOutputTokens ?? maxOutputTokens,
  };
}

/** Gemini tried to call a tool and failed, so a turn it leaves blank is a failed one. */
const BROKEN_CALL_FINISHES: ReadonlySet<string | undefined> = new Set([
  'MALFORMED_FUNCTION_CALL',
  'MALFORMED_RESPONSE',
  'UNEXPECTED_TOOL_CALL',
  'TOO_MANY_TOOL_CALLS',
  'MISSING_THOUGHT_SIGNATURE',
]);

/** For a call another model can take over. A blank answer stands, also a blocked one; one with no
 * candidates at all is a broken body (the transport reads it as `{}`) and moves on, and so does a
 * tool call that went wrong. */
function readGeminiAnswer(json: unknown): ToolTurn {
  const { candidates, promptFeedback } = json as {
    candidates?: unknown[];
    promptFeedback?: { blockReason?: string };
  };
  if (!candidates?.length && !promptFeedback?.blockReason) throw new Error('no candidates');
  const nameless = (
    candidates as
      Array<{ content?: { parts?: Array<{ functionCall?: { name?: string } }> } }> | undefined
  )?.some((c) => c.content?.parts?.some((part) => part.functionCall && !part.functionCall.name));
  if (nameless) throw new Error('a call without a name');
  const turn = geminiTurn(json);
  const finish = (candidates as Array<{ finishReason?: string }> | undefined)?.[0]?.finishReason;
  if (!turn.text && turn.toolCalls.length === 0 && BROKEN_CALL_FINISHES.has(finish)) {
    throw new Error(`finished with ${finish}`);
  }
  return turn;
}

/** An answer the parser cannot walk (JSON `null`, wrong types) counts as empty: the next step runs. */
async function readable(
  provider: AiProvider,
  answer: Promise<unknown>,
  parse: (json: unknown) => ToolTurn
): Promise<ToolTurn> {
  const json = await answer;
  try {
    return parse(json);
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    // The vendor charged for it, so what it used still counts.
    const usage = provider === 'gemini' ? extractGeminiUsage(json ?? {}) : answerUsage(json);
    throw emptyResponse(provider, `${provider} sent an unreadable answer`, usage);
  }
}

type StepTransport = {
  timeoutMs: number;
  signal?: AbortSignal;
  deadlineAt: number;
  hasOtherModel: boolean;
};

function callToolStep(
  step: ChainStep,
  req: LlmToolRequest,
  turn: ToolTurnRequest,
  transport: StepTransport
): Promise<ToolTurn> {
  const config = getModelConfig(req.feature);
  const keys = providerKeys(step.provider);
  switch (step.provider) {
    case 'gemini_free':
    case 'gemini_paid':
      return readable(
        'gemini',
        geminiRequest(
          geminiModelPath(step.model, 'generateContent'),
          buildToolRequestBody(req, config.thinkingBudget, config.defaultMaxOutputTokens),
          { ...transport, keys }
        ),
        transport.hasOtherModel ? readGeminiAnswer : geminiTurn
      );
    case 'anthropic':
      return readable(
        'anthropic',
        anthropicMessages(keys, buildAnthropicToolBody(step.model, turn), transport),
        parseAnthropicToolResponse
      );
    default: {
      const provider = step.provider;
      return readable(
        provider,
        chatCompletion(provider, keys, buildChatToolBody(provider, step.model, turn), {
          ...transport,
          sessionId: req.requestId,
        }),
        (json) => parseChatToolResponse(provider, json)
      );
    }
  }
}

/** OpenAI-compatible chat rejects more tools than this in one request. */
const CHAT_MAX_TOOLS = 128;

/** Not yet run on the guest tool eval (#950). */
const NOT_IN_TOOL_LOOP: ReadonlySet<ChainStep['provider']> = new Set(['groq']);

/** Forced tool calls (structured output, the assistant safety guard) are evaluated on Gemini only. */
const canTakeForcedCall = (provider: ChainStep['provider']) =>
  providerVendor(provider) === 'gemini';

/**
 * `eligible`: configured steps this kind of call may use. `steps`: those that can also take this
 * input. A step skipped for the input still makes a later answer a fallback, as in llmClient.
 */
function toolSteps(req: LlmToolRequest): { eligible: ChainStep[]; steps: ChainStep[] } {
  const mimeTypes = (req.history ?? []).flatMap((content) =>
    content.parts.flatMap((part) => ('inlineData' in part ? [part.inlineData.mimeType] : []))
  );
  const tooManyForChat = (req.tools?.length ?? 0) > CHAT_MAX_TOOLS;
  const forced = req.toolMode === 'any';
  const stepsIn = (chain: ChainStep[]) => {
    const eligible = chain.filter(
      (step) =>
        !NOT_IN_TOOL_LOOP.has(step.provider) &&
        isProviderConfigured(step.provider) &&
        (!forced || canTakeForcedCall(step.provider))
    );
    const steps = eligible.filter(
      (step) =>
        mimeTypes.every((mimeType) => acceptsMimeType(step.provider, mimeType)) &&
        !(tooManyForChat && isChatProvider(step.provider))
    );
    return { eligible, steps };
  };
  return stepsIn(toolLoopConfig(req.feature).chain);
}

/** The tool loop follows `AI_CHAIN_OVERRIDE_<FEATURE>` in live evals only. Deployed, the guest
 * features stay on Gemini and the assistant keeps its order, whatever the variable says. */
const toolLoopConfig = (feature: LlmToolRequest['feature']) =>
  getModelConfig(feature, { chainOverride: isStrictChainOverride(feature) });

const isChatProvider = (provider: ChainStep['provider']) =>
  provider === 'openai' || provider === 'groq' || provider === 'opencode_go';

export async function generateWithTools(req: LlmToolRequest): Promise<LlmToolResult> {
  const config = toolLoopConfig(req.feature);
  const started = Date.now();
  const trace: AiCallTrace = {
    promptId: req.prompt.id,
    promptVersion: req.prompt.version,
    requestId: req.requestId ?? crypto.randomUUID(),
  };
  const { organizationId, mode = 'credits' } = req.billing;
  if (organizationId && mode === 'credits' && !req.billing.quotaChecked) {
    await assertOrgAndPropertyAiQuota(organizationId, req.billing.propertyId ?? null, req.feature);
  }

  const cacheable =
    Boolean(req.cache) && !responseCacheDisabled() && !(req.history && req.history.length > 0);
  const cacheKey = cacheable
    ? await computePromptFingerprint({
        prompt: `${req.prompt.id}@${req.prompt.version}`,
        model: config.model,
        chain: config.chain.map((step) => `${step.provider}:${step.model}`),
        system: req.system,
        user: req.user ?? '',
        tools: req.tools?.map((t) => t.name) ?? [],
        toolMode: req.toolMode ?? 'auto',
        extras: req.cache?.extras ?? null,
      }).catch(() => null)
    : null;

  if (cacheKey) {
    const cached = await getCachedAiResponse(req.feature, cacheKey).catch(() => null);
    if (cached) {
      let toolCalls: LlmToolResult['toolCalls'] = [];
      let text: string | null = cached.responseText;
      try {
        const parsed = JSON.parse(cached.responseText);
        if (Array.isArray(parsed.toolCalls)) {
          toolCalls = parsed.toolCalls;
          text = parsed.text ?? null;
        }
      } catch {
        /* cached response is plain text */
      }
      trace.latencyMs = Date.now() - started;
      const creditsConsumed = await meter(req, { ...cached }, trace, true, 0);
      logCall(req, trace, {
        status: 'success',
        provider: cached.provider,
        model: cached.model,
        cacheHit: true,
      });
      return {
        toolCalls,
        text,
        creditsConsumed,
        latencyMs: trace.latencyMs,
        model: cached.model,
        provider: cached.provider,
      };
    }
  }

  const turn = toolTurnRequest(req, config.defaultMaxOutputTokens);
  const { eligible, steps } = toolSteps(req);
  let result: ChainResult<ToolTurn>;
  try {
    result = await runChain(
      steps,
      (step, ctx) =>
        callToolStep(step, req, turn, {
          timeoutMs: req.timeoutMs ?? step.timeoutMs,
          signal: req.signal,
          deadlineAt: ctx.deadlineAt,
          hasOtherModel: ctx.hasOtherModel,
        }).catch((err) => meterFailedStep(step, err)),
      {
        // The caller's time runs from the call, not from the end of the quota check.
        deadlineMs: Math.min(
          config.deadlineMs,
          (req.deadlineMs ?? Infinity) - (Date.now() - started)
        ),
        toolLoop: true,
        pii: config.pii,
        onTrip:
          organizationId && mode !== 'none' ? (trip) => void reportBreakerTrip(trip) : undefined,
        notConfigured: () =>
          new AiProviderError('gemini', 'not_configured', 'No AI provider is configured'),
      }
    );
  } catch (err) {
    trace.latencyMs = Date.now() - started;
    await recordCallFailure(req, trace, err);
    throw err;
  }

  const { value, step, fallbackUsed } = result;
  trace.latencyMs = Date.now() - started;
  trace.fallbackUsed = fallbackUsed || eligible.indexOf(step) > 0;
  const raw = {
    provider: providerVendor(step.provider),
    model: step.model,
    inputTokens: value.inputTokens,
    outputTokens: value.outputTokens,
  };
  // A host never pays more than the feature's own Gemini model would cost: not for another vendor,
  // and not for a dearer Gemini retry model.
  const geminiTokens =
    raw.provider !== 'gemini'
      ? geminiToolTokenFloor(turn, value)
      : step.model === config.model
        ? undefined
        : { inputTokens: value.inputTokens, outputTokens: value.outputTokens };
  const creditsConsumed = await meter(req, { ...raw, step, geminiTokens }, trace, false);

  if (cacheKey) {
    await setCachedAiResponse(req.feature, cacheKey, {
      ...raw,
      responseText: JSON.stringify({
        toolCalls: value.toolCalls,
        text: value.text,
      }),
      estimatedCostUsd: 0,
    }).catch(() => undefined);
  }

  logCall(req, trace, {
    status: 'success',
    provider: raw.provider,
    providerId: step.provider,
    model: step.model,
  });
  return {
    toolCalls: value.toolCalls,
    text: value.text,
    creditsConsumed,
    modelParts: value.modelParts,
    latencyMs: trace.latencyMs,
    model: step.model,
    provider: raw.provider,
  };
}

export type LlmToolStructuredResult<T> = {
  /** Validated payload, or null when the model returned nothing usable (callers must fail safe). */
  data: T | null;
  text: string | null;
  creditsConsumed: number;
};

/**
 * Structured output via a forced single function call (works alongside multi-round tool
 * history, which JSON mode does not). The payload is zod-validated; invalid output → null.
 */
export async function generateStructuredViaTool<T>(
  req: Omit<LlmToolRequest, 'tools' | 'toolMode'> & {
    jsonSchema: Record<string, unknown>;
    schema: z.ZodType<T>;
  }
): Promise<LlmToolStructuredResult<T>> {
  const { jsonSchema, schema, ...rest } = req;
  const call = (cache: LlmToolRequest['cache']) =>
    generateWithTools({
      ...rest,
      cache,
      tools: [
        {
          name: 'extract_structured_data',
          description: 'Return the structured data matching the requested schema.',
          parameters: jsonSchema,
        },
      ],
      toolMode: 'any',
    });

  let result = await call(rest.cache);
  let parsed = schema.safeParse(result.toolCalls[0]?.arguments);
  let creditsConsumed = result.creditsConsumed;

  // One retry when the model skipped the call or returned arguments that don't match the
  // schema — a transient slip, not worth failing the whole turn over. The retry skips the
  // response cache, which holds the bad first answer.
  if (!parsed.success) {
    result = await call(undefined);
    creditsConsumed += result.creditsConsumed;
    parsed = schema.safeParse(result.toolCalls[0]?.arguments);
  }

  if (!parsed.success) {
    logCall(
      rest,
      { promptId: rest.prompt.id, promptVersion: rest.prompt.version },
      {
        status: 'error',
        errorCode: 'invalid_output',
      }
    );
  }
  return {
    data: parsed.success ? parsed.data : null,
    text: result.text,
    creditsConsumed,
  };
}
