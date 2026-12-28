import type { Completion, LlmPart } from './providerAdapters.ts';
import type { ToolTurn, ToolTurnRequest } from './toolAdapters.ts';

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

/** Characters of the names and values in a JSON value, without its punctuation. */
function jsonChars(value: unknown): number {
  if (value === null || value === undefined) return 0;
  if (Array.isArray(value)) return value.reduce<number>((sum, item) => sum + jsonChars(item), 0);
  if (typeof value === 'object') {
    return Object.entries(value).reduce((sum, [key, v]) => sum + key.length + jsonChars(v), 0);
  }
  return String(value).length;
}

/** `geminiTokenFloor` for one tool-loop round: history, tool declarations and proposed calls. */
export function geminiToolTokenFloor(
  request: Pick<ToolTurnRequest, 'system' | 'history' | 'tools'>,
  answer: Pick<ToolTurn, 'text' | 'toolCalls'>
): TokenCount {
  let chars = request.system.length + jsonChars(request.tools);
  let media = 0;
  for (const part of request.history.flatMap((content) => content.parts)) {
    if ('inlineData' in part) media += 1;
    else if ('text' in part) chars += part.text.length;
    else if ('functionCall' in part) chars += jsonChars(part.functionCall);
    else chars += jsonChars(part.functionResponse);
  }
  return {
    inputTokens: Math.floor(chars / CHARS_PER_TOKEN) + media * TOKENS_PER_MEDIA_PART,
    outputTokens: Math.floor(
      ((answer.text?.length ?? 0) + jsonChars(answer.toolCalls)) / CHARS_PER_TOKEN
    ),
  };
}
