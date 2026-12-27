/**
 * Text embeddings through the gateway (Gemini `gemini-embedding-001`, 768 dimensions).
 *
 * Used by agent memory recall. A failed or unconfigured call returns null and the caller falls
 * back to full-text search, so an embedding outage degrades recall and never breaks a run.
 * Not metered: one call costs a tiny fraction of a credit and runs inside work that already is.
 */

import { logEvent } from '../requestLog.ts';
import { geminiModelPath, geminiRequest, isGeminiConfigured } from './llmTransport.ts';

export const EMBEDDING_MODEL = 'gemini-embedding-001';
export const EMBEDDING_DIMENSIONS = 768;

export type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

/** Unit length, so cosine similarity is comparable across the truncated 768-d vectors. */
export function normalizeVector(values: number[]): number[] {
  const norm = Math.sqrt(values.reduce((sum, v) => sum + v * v, 0));
  return norm > 0 ? values.map((v) => v / norm) : values;
}

export function parseEmbedding(json: Record<string, unknown>): number[] | null {
  const values = (json.embedding as { values?: unknown } | undefined)?.values;
  if (!Array.isArray(values) || values.length !== EMBEDDING_DIMENSIONS) return null;
  if (!values.every((v) => typeof v === 'number' && Number.isFinite(v))) return null;
  return normalizeVector(values as number[]);
}

export async function embedText(
  text: string,
  task: EmbeddingTask,
  options: { organizationId?: string | null; timeoutMs?: number } = {}
): Promise<number[] | null> {
  const input = text.trim().slice(0, 2000);
  if (!input || !isGeminiConfigured()) return null;
  const started = Date.now();
  try {
    const json = await geminiRequest(
      geminiModelPath(EMBEDDING_MODEL, 'embedContent'),
      {
        content: { parts: [{ text: input }] },
        taskType: task,
        outputDimensionality: EMBEDDING_DIMENSIONS,
      },
      { timeoutMs: options.timeoutMs ?? 8000 }
    );
    const vector = parseEmbedding(json);
    if (!vector) throw new Error('unexpected embedding shape');
    return vector;
  } catch (err) {
    logEvent('warn', {
      fn: 'ai-gateway',
      requestId: 'none',
      orgId: options.organizationId ?? undefined,
      event: 'ai.embedding.failed',
      meta: {
        model: EMBEDDING_MODEL,
        task,
        ms: Date.now() - started,
        error: err instanceof Error ? err.message.slice(0, 120) : 'unknown',
      },
    });
    return null;
  }
}

/** pgvector text form, for an RPC argument or a column write. */
export function toPgVector(values: number[] | null): string | null {
  return values ? `[${values.join(',')}]` : null;
}
