import type { Completion, LlmPart } from './providerAdapters.ts';

export type TokenCount = { inputTokens: number; outputTokens: number };

/**
 * Gemini read 3.9 to 4.2 characters per token on the receipt and import prompts, and 2.3 to 3.4
 * on their JSON answers (live evals, Dec 27, 2026). Dividing by 5 stays below its real count.
 */
const CHARS_PER_TOKEN = 5;
/** Lowest default Gemini charges for one image or PDF page (ai.google.dev media resolution). */
const TOKENS_PER_MEDIA_PART = 256;

/**
 * Low estimate of the tokens Gemini would have counted for the same request and answer. Claude
 * and OpenAI count images, PDFs and text differently, so their counts cannot price a host charge.
 */
export function geminiTokenFloor(
  request: { system: string; parts: LlmPart[] },
  answer: Pick<Completion, 'text'>
): TokenCount {
  let chars = request.system.length;
  let media = 0;
  for (const part of request.parts) {
    if ('text' in part) chars += part.text.length;
    else media += 1;
  }
  return {
    inputTokens: Math.floor(chars / CHARS_PER_TOKEN) + media * TOKENS_PER_MEDIA_PART,
    outputTokens: Math.floor(answer.text.length / CHARS_PER_TOKEN),
  };
}
