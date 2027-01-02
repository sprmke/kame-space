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
  HOST_FACING_UNAVAILABLE,
} from '../hostFacingError.ts';
import { handleEdgeError, jsonError, jsonResponse } from '../httpResponse.ts';
import { AiOutputValidationError, AiProviderError } from './llmClient.ts';

const HOST_FACING_DECLINED = 'That request was declined. Try asking another way.';

/** What a host reads when an AI call failed. The kind of failure picks it, so the provider's own
 * text never shows. */
export function aiFailureMessage(
  err: AiProviderError | AiOutputValidationError,
  fallback: string
): string {
  if (err instanceof AiOutputValidationError) return fallback;
  if (err.code === 'aborted') return 'Request cancelled';
  if (err.code === 'not_configured') return HOST_FACING_UNAVAILABLE;
  if (err.code === 'refused') return HOST_FACING_DECLINED;
  return err.code === 'quota_exhausted' || err.retryable ? HOST_FACING_BUSY : fallback;
}

/** What an assistant tool tells the model when it failed. The conversation goes to another provider
 * during an outage, so it never holds a provider's own text. */
export function toolErrorText(err: unknown, fallback: string): string {
  if (err instanceof AiProviderError && (err.code === 'timeout' || err.code === 'network')) {
    return 'The AI request timed out or lost its network connection.';
  }
  if (err instanceof AiProviderError || err instanceof AiOutputValidationError) {
    return aiFailureMessage(err, fallback);
  }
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
    return jsonError(req, aiFailureMessage(err, fallback), err.code === 'aborted' ? 499 : 503);
  }
  if (err instanceof AiOutputValidationError) {
    return jsonError(req, fallback, 502);
  }
  return handleEdgeError(req, err, logPrefix);
}
