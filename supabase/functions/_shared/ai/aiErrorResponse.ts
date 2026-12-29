/**
 * One HTTP mapping for AI failures, shared by every AI edge handler, so hosts never see provider
 * dumps (model ids, quota JSON, URLs) and each failure class gets a consistent status.
 */

import {
  isAiFeatureDisabledError,
  isAiPlatformDisabledError,
  isAiQuotaError,
} from '../aiUsageService.ts';
import {
  HOST_FACING_BUSY,
  HOST_FACING_GENERATION_FAILED,
  toHostFacingError,
} from '../hostFacingError.ts';
import { handleEdgeError, jsonError, jsonResponse } from '../httpResponse.ts';
import { AiOutputValidationError, AiProviderError } from './llmClient.ts';

const HOST_FACING_DECLINED = 'That request was declined. Try asking another way.';

/** What a host reads when a provider call failed: busy, declined, or the fallback. Never the
 * provider's text. */
export function providerFailureMessage(err: AiProviderError, fallback: string): string {
  if (err.code === 'refused') return HOST_FACING_DECLINED;
  const busy =
    err.code === 'rate_limited' ||
    err.code === 'timeout' ||
    err.code === 'quota_exhausted' ||
    err.retryable ||
    toHostFacingError(err) === HOST_FACING_BUSY;
  return busy ? HOST_FACING_BUSY : fallback;
}

/** What an assistant tool tells the model when it failed. The conversation goes to another provider
 * during an outage, so it never holds a provider's own text. */
export function toolErrorText(err: unknown, fallback: string): string {
  if (err instanceof AiProviderError) return providerFailureMessage(err, fallback);
  if (err instanceof AiOutputValidationError) return fallback;
  return err instanceof Error ? err.message : fallback;
}

export function aiErrorResponse(
  req: Request,
  err: unknown,
  logPrefix: string,
  fallback = HOST_FACING_GENERATION_FAILED
): Response | Promise<Response> {
  if (isAiQuotaError(err)) {
    return jsonResponse(req, { success: false, error: err.message, upgradeHook: true }, 429);
  }
  if (isAiPlatformDisabledError(err) || isAiFeatureDisabledError(err)) {
    return jsonError(req, err.message, 503);
  }
  if (err instanceof AiProviderError) {
    if (err.code === 'aborted') return jsonError(req, 'Request cancelled', 499);
    return jsonError(req, providerFailureMessage(err, fallback), 503);
  }
  if (err instanceof AiOutputValidationError) {
    return jsonError(req, fallback, 502);
  }
  return handleEdgeError(req, err, logPrefix);
}
