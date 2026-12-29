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
import { logEvent } from '../requestLog.ts';
import { reportBreakerTrip } from './breakerReport.ts';
import { runChain, type ChainResult, type StepContext } from './chainRunner.ts';
import { geminiToolTokenFloor } from './geminiTokens.ts';
import {
  logCall,
  meter,
  meterFailedStep,
  recordCallFailure,
  type LlmBilling,
} from './llmClient.ts';
import {
  AiProviderError,
  anthropicMessages,
  chatCompletion,
  GEMINI_API_BASE,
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
  | { text: string; thoughtSignature?: string }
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
      out.push({ text: part.text, ...(signature ? { thoughtSignature: signature } : {}) });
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

/** An answer the parser cannot walk (JSON `null`, wrong types) counts as empty: the next step runs. */
async function readable(
  provider: AiProvider,
  answer: Promise<unknown>,
  parse: (json: unknown) => ToolTurn
): Promise<ToolTurn> {
  try {
    return parse(await answer);
  } catch (err) {
    if (err instanceof AiProviderError) throw err;
    throw new AiProviderError(provider, 'empty_response', `${provider} sent an unreadable answer`);
  }
}

type StepTransport = {
  timeoutMs: number;
  signal?: AbortSignal;
  deadlineAt: number;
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
        geminiTurn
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
  const configured = stepsIn(getModelConfig(req.feature).chain);
  // An override with no step for this call (no key, no Gemini for the safety guard, too many
  // tools) must not switch AI off. In an eval it must: another provider's answer is no result.
  if (configured.steps.length > 0 || isStrictChainOverride(req.feature)) return configured;
  const fallback = stepsIn(getModelConfig(req.feature, { chainOverride: false }).chain);
  if (fallback.steps.length > 0) {
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: req.requestId ?? 'none',
      event: 'ai.chain.override_unusable',
      meta: { feature: req.feature },
    });
  }
  return fallback;
}

const isChatProvider = (provider: ChainStep['provider']) =>
  provider === 'openai' || provider === 'groq' || provider === 'opencode_go';

type ToolAttempt = (
  step: ChainStep,
  turn: ToolTurnRequest,
  transport: StepTransport,
  ctx: StepContext
) => Promise<ToolTurn>;

async function runToolCall(req: LlmToolRequest, attempt: ToolAttempt): Promise<LlmToolResult> {
  const config = getModelConfig(req.feature);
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

  const cacheable = Boolean(req.cache) && !(req.history && req.history.length > 0);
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
      };
    }
  }

  const turn = toolTurnRequest(req, config.defaultMaxOutputTokens);
  const { eligible, steps } = toolSteps(req);
  let result: ChainResult<ToolTurn>;
  try {
    result = await runChain(
      steps,
      (step, ctx) => {
        const vendor = providerVendor(step.provider);
        return attempt(
          step,
          turn,
          {
            timeoutMs: req.timeoutMs ?? step.timeoutMs,
            signal: req.signal,
            deadlineAt: ctx.deadlineAt,
          },
          ctx
        )
          .then((value) => {
            // Without another model to ask, a blank Gemini turn stands: the assistant can still
            // finish from the tool results it has.
            const blank = !value.text && value.toolCalls.length === 0;
            if (blank && ctx.canAskAnotherModel()) {
              throw emptyResponse(vendor, `${vendor} returned no text or tool call`, value);
            }
            return value;
          })
          .catch((err) => meterFailedStep(step, err));
      },
      {
        deadlineMs: Math.min(config.deadlineMs, req.deadlineMs ?? Infinity),
        shareDeadline: true,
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
  const geminiTokens = raw.provider === 'gemini' ? undefined : geminiToolTokenFloor(turn, value);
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
  };
}

export function generateWithTools(req: LlmToolRequest): Promise<LlmToolResult> {
  return runToolCall(req, (step, turn, transport) => callToolStep(step, req, turn, transport));
}

export type LlmStreamToolRequest = LlmToolRequest & {
  onTextDelta?: (delta: string) => void;
};

/**
 * Streams the round's text on a Gemini step (`streamGenerateContent`) until a function call
 * appears (then the caller should retract the preview); other providers answer in one piece.
 * A stream that fails before its first delta is retried on the same step without streaming;
 * once text reached the caller, a failure ends the call (no failover after the first token).
 * No surface calls this today: the assistant shows text only after its checks (#1042).
 */
export function generateWithToolsStream(req: LlmStreamToolRequest): Promise<LlmToolResult> {
  const onTextDelta = req.onTextDelta;
  if (!onTextDelta) return generateWithTools(req);
  return runToolCall(req, async (step, turn, transport, ctx) => {
    if (!step.provider.startsWith('gemini_')) {
      return callToolStep(step, req, turn, transport);
    }
    const streamed = await streamGeminiStep(step, req, transport, onTextDelta, ctx);
    return streamed ?? callToolStep(step, req, turn, transport);
  });
}

type GeminiEvent = {
  candidates?: Array<{ finishReason?: string; content?: { parts?: GeminiStreamPart[] } }>;
  usageMetadata?: unknown;
  error?: { message?: string };
};

type GeminiStreamPart = { text?: string; thought?: boolean; functionCall?: unknown };

/** The streamed Gemini turn, or null when the stream failed before any text reached the caller. */
async function streamGeminiStep(
  step: ChainStep,
  req: LlmToolRequest,
  transport: StepTransport,
  onTextDelta: (delta: string) => void,
  ctx: StepContext
): Promise<ToolTurn | null> {
  const config = getModelConfig(req.feature);
  const key = providerKeys(step.provider)[0];
  const url = `${GEMINI_API_BASE}/v1beta/${geminiModelPath(
    step.model,
    'streamGenerateContent'
  )}?alt=sse`;
  const timeoutSignal = AbortSignal.timeout(
    Math.max(1, Math.min(transport.timeoutMs, transport.deadlineAt - Date.now()))
  );
  const signal = req.signal ? AbortSignal.any([timeoutSignal, req.signal]) : timeoutSignal;

  let res: Response;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
      body: JSON.stringify(
        buildToolRequestBody(req, config.thinkingBudget, config.defaultMaxOutputTokens)
      ),
      signal,
    });
  } catch {
    if (req.signal?.aborted) {
      throw new AiProviderError('gemini', 'aborted', 'AI request cancelled');
    }
    return null;
  }
  if (!res.ok || !res.body) {
    await res.body?.cancel().catch(() => undefined);
    return null;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let seenToolCall = false;
  let streamedText = false;
  let finished = false;
  let last: GeminiEvent = {};
  let usageMetadata: unknown;
  const parts: GeminiStreamPart[] = [];

  // Each event carries only what is new, so the turn is every event's parts put together.
  const consumeEvent = (raw: string) => {
    const line = raw.trim();
    if (!line.startsWith('data:')) return;
    last = (JSON.parse(line.slice(5)) ?? {}) as GeminiEvent;
    if (last.error) throw new Error(last.error.message ?? 'Gemini sent an error in the stream');
    finished ||= Boolean(last.candidates?.[0]?.finishReason);
    usageMetadata = last.usageMetadata ?? usageMetadata;
    const added = last.candidates?.[0]?.content?.parts ?? [];
    parts.push(...added);
    if (parseToolCalls(last).length > 0) seenToolCall = true;
    if (seenToolCall) return;
    const delta = added.map((part) => (part.thought ? '' : (part.text ?? ''))).join('');
    if (!delta) return;
    streamedText = true;
    ctx.markStreamed();
    onTextDelta(delta);
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const events = buf.split(/\r?\n\r?\n/);
      buf = events.pop() ?? '';
      for (const event of events) consumeEvent(event);
    }
    if (buf.trim()) consumeEvent(buf);
    if (!finished) throw new Error('Gemini stream ended early');
  } catch (err) {
    await reader.cancel().catch(() => undefined);
    if (!streamedText) return null;
    throw new AiProviderError(
      'gemini',
      req.signal?.aborted ? 'aborted' : timeoutSignal.aborted ? 'timeout' : 'network',
      err instanceof Error ? err.message : 'Gemini stream failed'
    );
  }
  return geminiTurn({ ...last, usageMetadata, candidates: [{ content: { parts } }] });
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
