/**
 * The only module that talks HTTP to AI providers (Gemini, Groq, Anthropic, OpenAI, OpenCode Go). Everything that reaches a
 * model goes through here, so reliability rules live in one place:
 *
 * - Hard timeout per attempt (AbortSignal.timeout) combined with the caller's signal.
 * - Retries only on transient failures (network, timeout, 429, 5xx), with jittered exponential
 *   backoff that honors `retry-after` (capped so an edge request never stalls).
 * - Multi-key rotation for Gemini (free-tier projects); 401/403 moves to the next key without
 *   retrying, 400 fails fast (the request itself is wrong; another key will not fix it).
 * - API keys travel in headers, never in the URL (URLs end up in logs and traces).
 *
 * `scripts/dev/check-ai-gateway.mjs` fails CI if a provider host appears anywhere else.
 */

import { getGeminiApiKeys, getGroqApiKey, providerError } from '../aiGeminiKeys.ts';
import { logEvent } from '../requestLog.ts';
import type { AiProvider } from './providers.ts';

export type { AiProvider } from './providers.ts';

export const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com';
export const GROQ_CHAT_URL = 'https://api.groq.com/openai/v1/chat/completions';
const OPENAI_CHAT_URL = 'https://api.openai.com/v1/chat/completions';
const OPENAI_IMAGES_URL = 'https://api.openai.com/v1/images';
const ANTHROPIC_MESSAGES_URL = 'https://api.anthropic.com/v1/messages';
export const ANTHROPIC_VERSION = '2023-06-01';
const OPENCODE_GO_DEFAULT_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';

export type AiErrorCode =
  | 'not_configured'
  | 'timeout'
  | 'aborted'
  | 'rate_limited'
  | 'quota_exhausted'
  | 'auth'
  | 'bad_request'
  | 'provider_error'
  | 'network'
  | 'empty_response'
  | 'invalid_output';

export class AiProviderError extends Error {
  readonly provider: AiProvider;
  readonly code: AiErrorCode;
  readonly status: number | null;
  /** Provider `retry-after` header on 429/503, when sent. */
  readonly retryAfter: string | null;
  /** Model of the chain step that failed (set by chainRunner), for failure metering. */
  model: string | null = null;
  /** Tokens the provider reported on a failed answer (empty text), so its spend is still metered. */
  usage: { inputTokens: number; outputTokens: number } | null = null;
  /** The provider's own error code or reason, when it sends one. */
  readonly vendorCode: string | null;

  constructor(
    provider: AiProvider,
    code: AiErrorCode,
    message: string,
    status: number | null = null,
    retryAfter: string | null = null,
    vendorCode: string | null = null
  ) {
    super(message);
    this.name = 'AiProviderError';
    this.provider = provider;
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
    this.vendorCode = vendorCode;
  }

  get retryable(): boolean {
    return (
      this.code === 'timeout' ||
      this.code === 'rate_limited' ||
      this.code === 'network' ||
      (this.code === 'provider_error' && (this.status ?? 0) >= 500)
    );
  }
}

export type TransportOptions = {
  /** Per-attempt timeout. */
  timeoutMs: number;
  /** Caller cancellation (e.g. the edge request's own signal). */
  signal?: AbortSignal;
  /** Attempts per key for transient failures (default 2 = one retry). */
  attemptsPerKey?: number;
  /**
   * Extra HTTP statuses that mean "wrong key for this resource" (rotate, don't fail fast) —
   * e.g. 404 when polling a long-running operation owned by another key's project.
   */
  keySpecificStatuses?: number[];
  /** A failure this returns true for is thrown at once: no retry and no other key. */
  stopOn?: (error: AiProviderError) => boolean;
  /** Called with the key of each attempt, just before it is sent. */
  onAttempt?: (key: string) => void;
  /** A good answer that breaks off on the way is a lost connection, so it is asked again. Else it
   * reads as an empty answer: a second Veo submit, for one, would be a second paid video. */
  brokenAnswerIsLost?: boolean;
  /** Epoch ms after which no new attempt starts; each attempt's timeout is capped to it. */
  deadlineAt?: number;
};

const MAX_BACKOFF_MS = 4_000;
const BASE_BACKOFF_MS = 400;

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true }
    );
  });
}

/** Jittered exponential backoff; a provider `retry-after` wins when present (capped). */
export function backoffDelayMs(attempt: number, retryAfterHeader: string | null): number {
  const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  if (Number.isFinite(retryAfterSec) && retryAfterSec >= 0) {
    return Math.min(retryAfterSec * 1000, MAX_BACKOFF_MS);
  }
  const exp = BASE_BACKOFF_MS * 2 ** attempt;
  return Math.min(exp + Math.floor(Math.random() * BASE_BACKOFF_MS), MAX_BACKOFF_MS);
}

/** Prepaid credits or plan quota used up: Anthropic `credit balance`, OpenAI `insufficient_quota`. */
function isQuotaExhausted(json: unknown, message: string): boolean {
  const code = (json as { error?: { code?: unknown } } | null)?.error?.code;
  return code === 'insufficient_quota' || /credit balance is too low/i.test(message);
}

function classifyStatus(status: number, message: string, json: unknown): AiErrorCode {
  if (isQuotaExhausted(json, message)) return 'quota_exhausted';
  if (status === 429) return 'rate_limited';
  if (status === 401 || status === 403) return 'auth';
  // Gemini reports a bad/expired key as 400 API_KEY_INVALID — key-specific, so rotate.
  if (status === 400 && /api[_ ]key/i.test(message)) return 'auth';
  if (status >= 400 && status < 500) return 'bad_request';
  return 'provider_error';
}

type HttpAttempt = {
  url: string;
  headers: Record<string, string>;
  /** JSON text, or multipart form data (fetch sets its own Content-Type). */
  body?: string | FormData;
  method?: 'POST' | 'GET';
};

/** Codes that say enough without a message: the key, the account or a refused prompt. */
const CLEAR_CODES: ReadonlySet<string | null> = new Set([
  'invalid_api_key',
  'insufficient_quota',
  'moderation_blocked',
  'content_policy_violation',
]);

export const POLICY_WORDS =
  /safety|moderation|responsible ai|prohibited|content_blocked|(content|usage)[ _]polic/i;

/** Error types about the key, the account or its region: Claude's `error.type` and Google's
 * `error.status`. Google's `PERMISSION_DENIED` is not one: it can refuse a prompt too. */
export const ACCOUNT_ERROR_TYPES: ReadonlySet<unknown> = new Set([
  'authentication_error',
  'billing_error',
  'permission_error',
  'FAILED_PRECONDITION',
  'UNAUTHENTICATED',
]);

type VendorError = { code?: unknown; type?: unknown; status?: unknown; details?: unknown };

/** A code or reason that names a policy block, else `error.code`, an account error type, or the
 * reason Google puts in `error.details` (its `error.code` is a number). */
function vendorErrorCode(json: unknown): string | null {
  const error = (json as { error?: VendorError } | null)?.error;
  const details = Array.isArray(error?.details) ? error.details : [];
  const reasons = details.map((detail) => detail?.reason);
  const blocked = [error?.code, error?.type, error?.status, ...reasons].find(
    (name) => typeof name === 'string' && POLICY_WORDS.test(name)
  );
  if (blocked) return String(blocked);
  const reason = reasons.find((r) => typeof r === 'string');
  if (reason) return reason;
  const known = typeof error?.code === 'string' ? error.code : null;
  const accountType = [error?.type, error?.status].find((type) => ACCOUNT_ERROR_TYPES.has(type));
  if (!known && accountType) return String(accountType);
  return providerError(json, '') || CLEAR_CODES.has(known) ? known : UNREAD_BODY;
}

/** `vendorCode` of an HTTP error that does not say why: cut off, not JSON, or without a message. */
export const UNREAD_BODY = 'unread_body';

/** One HTTP attempt with timeout + caller signal. Returns parsed JSON or throws AiProviderError. */
async function attemptJson(
  provider: AiProvider,
  attempt: HttpAttempt,
  options: TransportOptions
): Promise<Record<string, unknown>> {
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs);
  const signal = options.signal ? AbortSignal.any([timeoutSignal, options.signal]) : timeoutSignal;
  let res: Response;
  try {
    res = await fetch(attempt.url, {
      method: attempt.method ?? 'POST',
      headers:
        attempt.body instanceof FormData
          ? attempt.headers
          : { 'Content-Type': 'application/json', ...attempt.headers },
      body: attempt.body,
      signal,
    });
  } catch (err) {
    if (options.signal?.aborted) {
      throw new AiProviderError(provider, 'aborted', 'AI request cancelled');
    }
    if (timeoutSignal.aborted) {
      throw new AiProviderError(
        provider,
        'timeout',
        `AI request timed out after ${options.timeoutMs}ms`
      );
    }
    throw new AiProviderError(
      provider,
      'network',
      err instanceof Error ? err.message : String(err)
    );
  }

  let json: Record<string, unknown>;
  try {
    json = (await res.json()) as Record<string, unknown>;
  } catch (err) {
    if (options.signal?.aborted) {
      throw new AiProviderError(provider, 'aborted', 'AI request cancelled');
    }
    if (timeoutSignal.aborted) {
      throw new AiProviderError(
        provider,
        'timeout',
        `AI request timed out after ${options.timeoutMs}ms`,
        res.status,
        null,
        res.ok ? undefined : UNREAD_BODY
      );
    }
    if (options.brokenAnswerIsLost && res.ok && !(err instanceof SyntaxError)) {
      throw new AiProviderError(provider, 'network', 'The answer broke off', res.status);
    }
    json = {};
  }
  if (!res.ok) {
    json ??= {};
    const message = providerError(json, `${provider} API returned ${res.status}`);
    throw new AiProviderError(
      provider,
      options.keySpecificStatuses?.includes(res.status)
        ? 'auth'
        : classifyStatus(res.status, message, json),
      message,
      res.status,
      res.headers.get('retry-after'),
      vendorErrorCode(json)
    );
  }
  return json;
}

/**
 * Which failure speaks for a mixed pool: a timeout, then another transient failure, then out of
 * credit, then rate limited.
 */
function failureRank(error: AiProviderError): number {
  if (error.code === 'rate_limited') return 1;
  if (error.code === 'quota_exhausted') return 2;
  return error.code === 'timeout' ? 4 : 3;
}

/**
 * Runs `attempt` across keys with retry/backoff. `buildAttempt(key)` returns the request for a
 * given key so each provider controls its own auth header.
 */
async function withRetries(
  provider: AiProvider,
  keys: string[],
  buildAttempt: (key: string) => HttpAttempt,
  options: TransportOptions
): Promise<Record<string, unknown>> {
  if (keys.length === 0) {
    throw new AiProviderError(provider, 'not_configured', `${provider} API key is not configured`);
  }
  const attemptsPerKey = Math.max(1, options.attemptsPerKey ?? 2);
  const start = nextKeyStartIndex(provider, keys.length);
  let lastError: AiProviderError | null = null;
  let otherKeyError: AiProviderError | null = null;
  let keyError: AiProviderError | null = null;
  let sawAuth = false;
  // The last failure of the key being tried joins `otherKeyError` once the key is done, so a
  // key that fails twice counts once, by its final outcome.
  const settleKey = () => {
    if (keyError && (!otherKeyError || failureRank(keyError) >= failureRank(otherKeyError))) {
      otherKeyError = keyError;
    }
    keyError = null;
  };
  // `auth` means every key was rejected (the breaker then parks the pool for an hour). A pool
  // with a rejected key and others failing for another reason reports that reason whatever the
  // key order: a transient failure first (the key may be healthy), then out of credit, then rate
  // limited.
  const poolError = (): AiProviderError | null => {
    settleKey();
    return sawAuth && otherKeyError ? otherKeyError : lastError;
  };

  for (let k = 0; k < keys.length; k++) {
    const key = keys[(start + k) % keys.length];
    for (let attempt = 0; attempt < attemptsPerKey; attempt++) {
      const remainingMs = (options.deadlineAt ?? Infinity) - Date.now();
      if (remainingMs <= 0) {
        throw poolError() ?? new AiProviderError(provider, 'timeout', 'AI call deadline reached');
      }
      options.onAttempt?.(key);
      try {
        return await attemptJson(provider, buildAttempt(key), {
          ...options,
          timeoutMs: Math.min(options.timeoutMs, remainingMs),
        });
      } catch (err) {
        const error = err as AiProviderError;
        lastError = error;
        if (error.code === 'auth') sawAuth = true;
        keyError = error.code === 'auth' ? null : error;
        if (error.code === 'aborted' || error.code === 'bad_request') throw error;
        if (options.stopOn?.(error)) throw error;
        if (error.code === 'auth') break; // key-specific: next key, no retry
        if (!error.retryable) break;
        if (attempt < attemptsPerKey - 1) {
          const waitMs = Math.min(
            backoffDelayMs(attempt, error.retryAfter),
            (options.deadlineAt ?? Infinity) - Date.now()
          );
          await sleep(Math.max(0, waitMs), options.signal).catch(() => {
            throw new AiProviderError(provider, 'aborted', 'AI request cancelled');
          });
        }
      }
    }
    settleKey();
  }
  throw (
    poolError() ?? new AiProviderError(provider, 'provider_error', `${provider} request failed`)
  );
}

const keyCursor: Record<AiProvider, number> = {
  gemini: 0,
  groq: 0,
  anthropic: 0,
  openai: 0,
  opencode_go: 0,
};

/** Test-only: make key rotation start at the first configured key again. */
export function resetKeyRotationForTests(): void {
  for (const provider of Object.keys(keyCursor) as AiProvider[]) keyCursor[provider] = 0;
}

/** Round-robin starting key per isolate so free-tier load spreads across projects. */
function nextKeyStartIndex(provider: AiProvider, keyCount: number): number {
  // A pool of one has nothing to rotate, and must not reset the turn of its provider's larger pool.
  if (keyCount === 1) return 0;
  const start = keyCursor[provider] % keyCount;
  keyCursor[provider] = (keyCursor[provider] + 1) % keyCount;
  return start;
}

export function geminiModelPath(model: string, method: string): string {
  return `models/${model}:${method}`;
}

type GeminiRequestOptions = TransportOptions & {
  apiVersion?: 'v1beta' | 'v1alpha';
  method?: 'POST' | 'GET';
  /** Key pool for this call; defaults to getGeminiApiKeys(). */
  keys?: string[];
};

/**
 * POST/GET a Gemini REST path and also return the key that succeeded. Only for flows that must
 * reuse the same project's key for a follow-up call (e.g. downloading a Veo video file).
 */
export async function geminiRequestWithKey(
  path: string,
  body: unknown,
  options: GeminiRequestOptions
): Promise<{ json: Record<string, unknown>; apiKey: string }> {
  const url = `${GEMINI_API_BASE}/${options.apiVersion ?? 'v1beta'}/${path.replace(/^\/+/, '')}`;
  let usedKey = '';
  const json = await withRetries(
    'gemini',
    options.keys ?? getGeminiApiKeys(),
    (key) => {
      usedKey = key;
      return {
        url,
        method: options.method ?? 'POST',
        headers: { 'x-goog-api-key': key },
        body: options.method === 'GET' ? undefined : JSON.stringify(body),
      };
    },
    options
  );
  return { json, apiKey: usedKey };
}

/**
 * POST/GET a Gemini REST path (e.g. `models/gemini-2.5-flash:generateContent`,
 * `operations/abc`), with rotation, retries and timeout.
 */
export async function geminiRequest(
  path: string,
  body: unknown,
  options: GeminiRequestOptions
): Promise<Record<string, unknown>> {
  return (await geminiRequestWithKey(path, body, options)).json;
}

export type ChatCompletionProvider = 'groq' | 'openai' | 'opencode_go';

function chatCompletionUrl(provider: ChatCompletionProvider): string {
  if (provider === 'groq') return GROQ_CHAT_URL;
  if (provider === 'openai') return OPENAI_CHAT_URL;
  return `${openCodeBaseUrl().replace(/\/+$/, '')}/chat/completions`;
}

let warnedInsecureOpenCodeUrl = false;

/** OPENCODE_GO_BASE_URL when it is HTTPS; anything else would send the key in clear text. */
function openCodeBaseUrl(): string {
  const base = Deno.env.get('OPENCODE_GO_BASE_URL')?.trim();
  if (!base) return OPENCODE_GO_DEFAULT_BASE_URL;
  if (URL.canParse(base) && new URL(base).protocol === 'https:') return base;
  if (!warnedInsecureOpenCodeUrl) {
    warnedInsecureOpenCodeUrl = true;
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: 'none',
      event: 'ai.opencode_go.insecure_base_url',
      meta: { fallback: OPENCODE_GO_DEFAULT_BASE_URL },
    });
  }
  return OPENCODE_GO_DEFAULT_BASE_URL;
}

export function openCodeSessionId(id: string = crypto.randomUUID()): string {
  return id.startsWith('ses_') ? id : `ses_${id.replace(/[^A-Za-z0-9]/g, '')}`;
}

/** OpenAI-compatible chat completion (OpenAI, OpenCode Go, Groq). */
export function chatCompletion(
  provider: ChatCompletionProvider,
  keys: string[],
  body: Record<string, unknown>,
  options: TransportOptions & { sessionId?: string }
): Promise<Record<string, unknown>> {
  return withRetries(
    provider,
    keys,
    (key) => ({
      url: chatCompletionUrl(provider),
      headers: {
        Authorization: `Bearer ${key}`,
        // OpenCode Go serves its models only to requests that carry a `ses_<id>` session id.
        ...(provider === 'opencode_go'
          ? { 'x-opencode-session': openCodeSessionId(options.sessionId) }
          : {}),
      },
      body: JSON.stringify(body),
    }),
    options
  );
}

/** Anthropic Messages API (`POST /v1/messages`). */
export function anthropicMessages(
  keys: string[],
  body: Record<string, unknown>,
  options: TransportOptions
): Promise<Record<string, unknown>> {
  return withRetries(
    'anthropic',
    keys,
    (key) => ({
      url: ANTHROPIC_MESSAGES_URL,
      headers: { 'x-api-key': key, 'anthropic-version': ANTHROPIC_VERSION },
      body: JSON.stringify(body),
    }),
    options
  );
}

/**
 * OpenAI image API: `generations` takes JSON; `edits` takes multipart form data with the
 * reference images as `image[]`.
 */
export function openAiImages(
  keys: string[],
  endpoint: 'generations' | 'edits',
  body: Record<string, unknown> | FormData,
  options: TransportOptions
): Promise<Record<string, unknown>> {
  return withRetries(
    'openai',
    keys,
    (key) => ({
      url: `${OPENAI_IMAGES_URL}/${endpoint}`,
      headers: { Authorization: `Bearer ${key}` },
      body: body instanceof FormData ? body : JSON.stringify(body),
    }),
    options
  );
}

export function isGeminiConfigured(): boolean {
  return getGeminiApiKeys().length > 0;
}

export function isGroqConfigured(): boolean {
  return Boolean(getGroqApiKey());
}
