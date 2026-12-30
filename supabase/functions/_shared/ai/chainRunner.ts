/**
 * Runs a feature's provider chain (aiModelRouter `chain`): the first healthy, configured step
 * answers; a failure moves to the next step only when another provider could succeed.
 *
 * | Error                                       | Next step?           | Breaker (per provider + model)   |
 * | ------------------------------------------- | -------------------- | -------------------------------- |
 * | quota_exhausted (credits or plan used up)   | yes                  | down 1 hour                      |
 * | rate_limited (429)                          | yes                  | down `retry-after`, else 60 s    |
 * | timeout                                     | yes, to another model | down 60 s after 3 in 2 minutes  |
 * | network, provider_error (5xx)               | yes                  | down 60 s after 3 in 2 minutes   |
 * | auth (every key in the pool 401/403)        | yes                  | down 1 hour, plus an error log   |
 * | not_configured                              | yes                  | none                             |
 * | empty_response (refusal, blocked output)    | once, another model  | none                             |
 * | bad_request (400)                           | to another adapter   | none                             |
 * | refused (tool loop: prompt declined)        | no                   | none                             |
 * | aborted                                     | no                   | none                             |
 *
 * A provider at or over its `AI_BUDGET_USD_<PROVIDER>` cap is dropped before the first call
 * (providerBudget.ts); when that leaves no step the call fails with quota_exhausted.
 *
 * "Another model" skips the later steps that call the same model on another key pool (Gemini
 * free then paid): a slow or empty answer repeats there, and the deadline is better spent on Groq.
 *
 * "Another adapter" skips the later steps that use the same wire format (Gemini, Anthropic,
 * OpenAI-compatible chat): a 400 repeats there, but a different format may accept the request.
 * The call stops when no step with another adapter is left.
 *
 * The breaker lives in this isolate only (issue #742): an exhausted provider costs at most one
 * failed call per isolate per window. When every step is down the chain runs anyway, so the
 * breaker never turns a feature off by itself. A step after the first starts only when at
 * least MIN_STEP_MS of the feature's deadline is left, and no step may use the MIN_STEP_MS (plus
 * HANDOFF_MARGIN_MS to settle) that each later distinct provider is owed, so a slow Gemini pool
 * cannot starve Groq. In the tool loop a step may use half of the time left while another model
 * comes later (`toolLoop`). A timeout caused by the shrinking deadline does not count against the
 * provider, unless an attempt had run for its whole timeout (`hung`). Once a step has streamed
 * output to the caller its failure ends the call (no failover after the first token).
 */

import type { ChainStep } from '../aiModelRouter.ts';
import { logEvent } from '../requestLog.ts';
import type { BreakerTrip } from './breakerReport.ts';
import { AiProviderError } from './llmTransport.ts';
import { stepsWithinBudget } from './providerBudget.ts';
import { allowsPii, providerVendor } from './providers.ts';

const MIN_STEP_MS = 1_000;
/** Time a step needs after its cutoff to settle (timeout and retry cleanup). */
const HANDOFF_MARGIN_MS = 250;
/** The tool loop: enough for another model to answer a round. */
const OTHER_MODEL_MS = 12_000;
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const FAILURE_WINDOW_MS = 2 * MINUTE_MS;
const FAILURES_TO_TRIP = 3;

type BreakerState = { downUntil: number; failures: number[] };

const breakers = new Map<string, BreakerState>();

/** The tool loop keeps its own state: its load must not move a feature that writes text to its
 * next provider, nor the other way round. */
const breakerKey = (step: ChainStep, toolLoop = false) =>
  `${toolLoop ? 'tools:' : ''}${step.provider}:${step.model}`;

export function resetBreakersForTests(): void {
  breakers.clear();
}

export function isStepDown(step: ChainStep, now = Date.now(), toolLoop = false): boolean {
  return (breakers.get(breakerKey(step, toolLoop))?.downUntil ?? 0) > now;
}

function retryAfterMs(header: string | null): number {
  const seconds = header ? Number(header) : NaN;
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, HOUR_MS) : MINUTE_MS;
}

function recordFailure(
  step: ChainStep,
  err: AiProviderError,
  now: number,
  toolLoop?: boolean
): BreakerTrip | null {
  const key = breakerKey(step, toolLoop);
  const state = breakers.get(key) ?? { downUntil: 0, failures: [] };
  switch (err.code) {
    case 'quota_exhausted':
      state.downUntil = now + HOUR_MS;
      break;
    case 'rate_limited':
      state.downUntil = now + retryAfterMs(err.retryAfter);
      break;
    case 'auth':
      state.downUntil = now + HOUR_MS;
      logEvent('error', {
        fn: 'ai-gateway',
        requestId: 'none',
        event: 'ai.provider.auth_failed',
        meta: { provider: step.provider, model: step.model, status: err.status },
      });
      break;
    case 'timeout':
    case 'network':
    case 'provider_error':
      state.failures = [...state.failures.filter((t) => now - t < FAILURE_WINDOW_MS), now];
      breakers.set(key, state);
      if (state.failures.length < FAILURES_TO_TRIP) return null;
      state.downUntil = now + MINUTE_MS;
      state.failures = [];
      break;
    default:
      return null;
  }
  breakers.set(key, state);
  return { step, code: err.code, downUntil: state.downUntil };
}

function failsOver(err: AiProviderError): boolean {
  return err.code !== 'aborted' && err.code !== 'invalid_output' && err.code !== 'refused';
}

type Adapter = 'gemini' | 'anthropic' | 'chat';

function adapterOf(step: ChainStep): Adapter {
  if (step.provider === 'gemini_free' || step.provider === 'gemini_paid') return 'gemini';
  return step.provider === 'anthropic' ? 'anthropic' : 'chat';
}

export type StepContext = {
  /** Epoch ms this step must finish by (the call deadline less the time later providers are
   * owed); pass to the transport as `deadlineAt`. */
  deadlineAt: number;
  /** Call once output has reached the caller; later failures no longer fail over. No caller
   * yet. */
  markStreamed: () => void;
  /** True while a later step can ask another model. */
  hasOtherModel: boolean;
};

export type ChainResult<T> = {
  value: T;
  step: ChainStep;
  /** True when a step before the answering one was skipped or failed. */
  fallbackUsed: boolean;
};

/**
 * Runs `attempt` over `steps` (already filtered to configured providers that accept the input)
 * until one succeeds. Throws the last provider error when none does. For a `pii` feature, steps
 * whose provider may not see personal data are dropped here, whatever chain or override built them.
 */
export async function runChain<T>(
  steps: ChainStep[],
  attempt: (step: ChainStep, ctx: StepContext) => Promise<T>,
  options: {
    deadlineMs: number;
    notConfigured: () => AiProviderError;
    pii: boolean;
    /** The tool loop: while another model comes after it, a step may use half of the time left, or
     * one whole timeout when that still leaves the other model `OTHER_MODEL_MS`. Failures count on
     * the tool loop's own breaker. */
    toolLoop?: boolean;
    onTrip?: (trip: BreakerTrip) => void;
  }
): Promise<ChainResult<T>> {
  const started = Date.now();
  const deadlineAt = started + options.deadlineMs;
  const usable = options.pii ? steps.filter((step) => allowsPii(step.provider)) : steps;
  if (usable.length === 0) throw options.notConfigured();
  const affordable = await stepsWithinBudget(usable, started);
  if (affordable.length === 0) {
    throw new AiProviderError(
      providerVendor(usable[0].provider),
      'quota_exhausted',
      'The AI budget cap is reached for every provider this feature can use'
    );
  }
  const open = affordable.filter((step) => !isStepDown(step, started, options.toolLoop));
  const order = open.length > 0 ? open : affordable;

  let lastError: AiProviderError | null = null;
  let emptyRetried = false;
  const skipModels = new Set<string>();
  const skipAdapters = new Set<Adapter>();

  for (const [i, step] of order.entries()) {
    if (skipModels.has(step.model) || skipAdapters.has(adapterOf(step))) continue;
    if (i > 0 && deadlineAt - Date.now() < MIN_STEP_MS) break;
    const later = order
      .slice(i + 1)
      .filter((s) => !skipModels.has(s.model) && !skipAdapters.has(adapterOf(s)));
    const laterProviders = new Set(later.map((s) => s.provider));
    laterProviders.delete(step.provider);
    const now = Date.now();
    const reservedAt = deadlineAt - laterProviders.size * (MIN_STEP_MS + HANDOFF_MARGIN_MS);
    const hasOtherModel = later.some((s) => s.model !== step.model);
    const shared = Math.max(
      now + (reservedAt - now) / 2,
      Math.min(now + step.timeoutMs, reservedAt - OTHER_MODEL_MS)
    );
    const stepDeadlineAt = Math.min(
      deadlineAt,
      Math.max(options.toolLoop && hasOtherModel ? shared : reservedAt, now + MIN_STEP_MS)
    );
    let streamed = false;
    try {
      const value = await attempt(step, {
        deadlineAt: stepDeadlineAt,
        markStreamed: () => (streamed = true),
        hasOtherModel,
      });
      breakers.delete(breakerKey(step, options.toolLoop));
      return { value, step, fallbackUsed: steps.indexOf(step) > 0 };
    } catch (err) {
      if (!(err instanceof AiProviderError)) throw err;
      err.model = step.model;
      const cutByDeadline = err.code === 'timeout' && stepDeadlineAt - Date.now() < MIN_STEP_MS;
      // A provider that hung for a whole timeout counts, even when the deadline cut its last retry.
      const cutShort = cutByDeadline && !err.hung;
      const trip = cutShort ? null : recordFailure(step, err, Date.now(), options.toolLoop);
      if (trip) options.onTrip?.(trip);
      lastError = err;
      if (streamed || !failsOver(err)) throw err;
      if (err.code === 'empty_response') {
        if (emptyRetried) throw err;
        emptyRetried = true;
      }
      if (err.code === 'empty_response' || err.code === 'timeout') skipModels.add(step.model);
      if (err.code === 'bad_request') skipAdapters.add(adapterOf(step));
    }
  }
  throw lastError;
}
