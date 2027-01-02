/**
 * Text embeddings through the gateway (Gemini `gemini-embedding-001`, 768 dimensions).
 *
 * Used by agent memory recall. A failed or unconfigured call returns null and the caller falls
 * back to full-text search, so an embedding outage degrades recall and never breaks a run.
 * The org's AI switches apply: a blocked org gets no embedding call.
 */

import { resolveAiFeatureBlocker } from '../aiUsageService.ts';
import { logEvent } from '../requestLog.ts';
import { geminiModelPath, geminiRequest, isGeminiConfigured } from './llmTransport.ts';

export const EMBEDDING_MODEL = 'gemini-embedding-001';
export const EMBEDDING_DIMENSIONS = 768;
const EMBEDDING_TIMEOUT_MS = 8000;

export type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/** Unit length, so cosine similarity is comparable across the truncated 768-d vectors. */
export function normalizeVector(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
  return norm > 0 ? values.map((v) => v / norm) : values;
}

export function parseEmbedding(json: Record<string, unknown>): number[] | null {
  const values = (json.embedding as { values?: unknown } | undefined)?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) return null;
  if (!values.every((v): v is number => typeof v === 'number' && Number.isFinite(v))) return null;
  return normalizeVector(values);
}

function logEmbeddingFailure(
  task: EmbeddingTask,
  organizationId: string,
  started: number,
  reason: string
) {
  logEvent('warn', {
    fn: 'ai-gateway',
    requestId: 'none',
    orgId: organizationId,
    event: 'ai.embedding.failed',
    meta: { model: EMBEDDING_MODEL, task, ms: Date.now() - started, error: reason.slice(0, 120) },
  });
}

/** A fixed code, never the provider's message (it can echo request text). */
function failureCode(err: unknown): string {
  const status = err instanceof Error ? /\b([45]\d\d)\b/.exec(err.message)?.[1] : undefined;
  return status ? `http_${status}` : 'request_failed';
}

export async function embedText(
  text: string,
  task: EmbeddingTask,
  organizationId: string
): Promise<number[] | null> {
  if (!text || !isGeminiConfigured()) return null;
  if (await resolveAiFeatureBlocker(organizationId, 'agent_triage')) return null;
  const started = Date.now();
  let json: Record<string, unknown>;
  try {
    json = await geminiRequest(
      geminiModelPath(EMBEDDING_MODEL, 'embedContent'),
      {
        content: { parts: [{ text }] },
        taskType: task,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
      { timeoutMs: EMBEDDING_TIMEOUT_MS }
    );
  } catch (err) {
    logEmbeddingFailure(task, organizationId, started, failureCode(err));
    return null;
  }
  const vector = parseEmbedding(json);
  if (!vector) logEmbeddingFailure(task, organizationId, started, 'unexpected_shape');
  return vector;
}

/** pgvector text form, for an RPC argument or a column write. */
export function toPgVector(values: number[] | null): string | null {
  return values ? `[${values.join(',')}]` : null;
}
