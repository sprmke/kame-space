/**
 * Tool-calling wire format for Claude (Messages `tool_use`). The tool loop keeps its history in Gemini's shape; each round is
 * translated here, so a turn can move between providers without the callers knowing.
 *
 * Gemini function calls carry no id, so ids are rebuilt by position on every round: the n-th
 * call of a model turn pairs with the response of the same name in the next user turn. A turn
 * Claude wrote keeps its own message and ids (`claudeTurns`).
 */

import { toolParametersToJsonSchema } from './jsonSchema.ts';
import type { GeminiContent, GeminiContentPart, ToolDeclaration } from './llmTools.ts';
import { emptyResponse } from './providerAdapters.ts';

export type ToolMode = 'auto' | 'any' | 'none';

export type ToolTurnRequest = {
  system: string;
  history: GeminiContent[];
  tools: ToolDeclaration[];
  toolMode: ToolMode;
  temperature: number;
  maxOutputTokens: number;
};

export type ToolTurn = {
  toolCalls: Array<{ name: string; arguments: Record<string, unknown> }>;
  text: string | null;
  /** The model turn in Gemini's shape, for the caller to append to history. */
  modelParts: GeminiContentPart[];
  inputTokens: number;
  outputTokens: number;
};

/**
 * Google's documented value for a call another model made: Gemini skips its signature check.
 * Any other made-up value is refused with "Corrupted thought signature".
 */
export const MISSING_THOUGHT_SIGNATURE_PLACEHOLDER = 'context_engineering_is_the_way_to_go';

type Block =
  | { kind: 'text'; text: string }
  | { kind: 'media'; mimeType: string; data: string }
  | { kind: 'call'; id: string; name: string; args: Record<string, unknown> }
  | { kind: 'result'; id: string; response: Record<string, unknown> };

type Message = { role: 'user' | 'assistant'; blocks: Block[]; claude?: ClaudeBlock[] };

type ClaudeBlock = {
  type?: string;
  text?: string;
  id?: string;
  name?: string;
  input?: unknown;
};

/**
 * Claude's own message for the turns it wrote, by the `modelParts` the caller puts in history.
 * Claude asks for its signed progress blocks back unchanged; Gemini refuses unknown fields, so
 * they cannot sit in the shared history.
 */
const claudeTurns = new WeakMap<GeminiContentPart[], ClaudeBlock[]>();

const NOT_RUN = { error: 'This tool call was not run.' };

function toMessages(history: GeminiContent[]): Message[] {
  const out: Message[] = [];
  let pending: Array<{ id: string; name: string }> = [];
  const closePending = () => {
    if (pending.length === 0) return;
    out.push({
      role: 'user',
      blocks: pending.map((call) => ({
        kind: 'result',
        id: call.id,
        response: NOT_RUN,
      })),
    });
    pending = [];
  };

  for (const [turn, content] of history.entries()) {
    const blocks: Block[] = [];
    if (content.role === 'model') {
      closePending();
      const claude = claudeTurns.get(content.parts);
      const claudeIds = claude?.filter((b) => b.type === 'tool_use').map((b) => b.id) ?? [];
      for (const [index, part] of content.parts.entries()) {
        if ('functionCall' in part) {
          const id = claudeIds.shift() ?? `call_${turn}_${index}`;
          pending.push({ id, name: part.functionCall.name });
          blocks.push({
            kind: 'call',
            id,
            name: part.functionCall.name,
            args: part.functionCall.args,
          });
        } else if ('text' in part && !part.thought && part.text.trim()) {
          // Gemini's own thoughts go back to Gemini only.
          blocks.push({ kind: 'text', text: part.text });
        }
      }
      if (blocks.length > 0) out.push({ role: 'assistant', blocks, claude });
      continue;
    }
    const results: Block[] = [];
    for (const part of content.parts) {
      if ('functionResponse' in part) {
        const { name, response } = part.functionResponse;
        const at = pending.findIndex((call) => call.name === name);
        const [call] = at >= 0 ? pending.splice(at, 1) : [];
        if (call) results.push({ kind: 'result', id: call.id, response });
        else {
          blocks.push({
            kind: 'text',
            text: `Result of ${name}: ${JSON.stringify(response)}`,
          });
        }
      } else if ('inlineData' in part) {
        blocks.push({ kind: 'media', ...part.inlineData });
      } else if ('text' in part && part.text.trim()) {
        blocks.push({ kind: 'text', text: part.text });
      }
    }
    for (const call of pending) {
      results.push({ kind: 'result', id: call.id, response: NOT_RUN });
    }
    pending = [];
    if (results.length + blocks.length > 0) {
      out.push({ role: 'user', blocks: [...results, ...blocks] });
    }
  }
  closePending();
  return out;
}

/** A model turn rebuilt from its text and calls, in a form Gemini accepts back. */
export function modelPartsFrom(
  text: string | null,
  calls: ReadonlyArray<{ name: string; arguments: Record<string, unknown> }>
): GeminiContentPart[] {
  return [
    ...(text ? [{ text }] : []),
    ...calls.map((call, i) => ({
      functionCall: { name: call.name, args: call.arguments },
      ...(i === 0 ? { thoughtSignature: MISSING_THOUGHT_SIGNATURE_PLACEHOLDER } : {}),
    })),
  ];
}

/**
 * Claude Messages body. Thinking stays off in the tool loop. Sonnet 5.5 turns it off with
 * `between_tools` and can still send signed progress blocks, which go back as they came.
 */
export function buildAnthropicToolBody(model: string, req: ToolTurnRequest) {
  const sonnet = model.startsWith('claude-sonnet');
  type Content = Record<string, unknown>[];
  const messages = toMessages(req.history).map((message): { role: string; content: Content } => ({
    role: message.role,
    content:
      message.claude ??
      message.blocks.map((block) => {
        switch (block.kind) {
          case 'text':
            return { type: 'text', text: block.text };
          case 'media': {
            const source = {
              type: 'base64',
              media_type: block.mimeType,
              data: block.data,
            };
            return block.mimeType === 'application/pdf'
              ? { type: 'document', source }
              : { type: 'image', source };
          }
          case 'call':
            return {
              type: 'tool_use',
              id: block.id,
              name: block.name,
              input: block.args,
            };
          case 'result':
            return {
              type: 'tool_result',
              tool_use_id: block.id,
              content: JSON.stringify(block.response),
            };
        }
      }),
  }));
  return {
    model,
    max_tokens: req.maxOutputTokens,
    ...(req.system.trim() ? { system: req.system } : {}),
    messages,
    ...(req.tools.length > 0
      ? {
          tools: req.tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            input_schema: toolParametersToJsonSchema(tool.parameters),
          })),
          tool_choice: { type: req.toolMode },
        }
      : {}),
    thinking: { type: sonnet ? 'between_tools' : 'disabled' },
    output_config: { effort: 'low' },
  };
}

/** What a Claude answer says it used, also when the rest cannot be read. */
export function claudeUsage(json: unknown): { inputTokens: number; outputTokens: number } {
  const usage = (json as { usage?: Record<string, unknown> } | null)?.usage;
  return {
    inputTokens: Number(usage?.input_tokens ?? 0) || 0,
    outputTokens: Number(usage?.output_tokens ?? 0) || 0,
  };
}

export function parseAnthropicToolResponse(json: unknown): ToolTurn {
  const body = json as {
    content?: ClaudeBlock[];
    stop_reason?: string;
  };
  const usage = claudeUsage(json);
  if (body.stop_reason === 'refusal') {
    throw emptyResponse('anthropic', 'Claude declined the prompt', usage, 'refused');
  }
  const cutOff =
    body.stop_reason === 'max_tokens' || body.stop_reason === 'model_context_window_exceeded';
  if (cutOff) {
    throw emptyResponse('anthropic', 'Claude was cut off before it finished', usage);
  }
  const blocks = body.content ?? [];
  const unreadable = blocks.some(
    (block) => block.type === 'text' && typeof block.text !== 'string'
  );
  const callMissing =
    body.stop_reason === 'tool_use' && !blocks.some((block) => block.type === 'tool_use');
  if (unreadable || callMissing) {
    throw emptyResponse('anthropic', 'Claude returned an answer that cannot be read', usage);
  }
  const text =
    blocks
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('')
      .trim() || null;
  const toolCalls = blocks
    .filter((block) => block.type === 'tool_use')
    .map((block) => toolCall(block, usage));
  if (!text && toolCalls.length === 0) {
    throw emptyResponse('anthropic', 'Claude returned no text or tool call', usage);
  }
  const modelParts = modelPartsFrom(text, toolCalls);
  claudeTurns.set(modelParts, blocks);
  return { toolCalls, text, modelParts, ...usage };
}

/** One proposed call. Without an id, a name or an object of arguments nothing of the round may run. */
function toolCall(
  { id, name, input }: ClaudeBlock,
  usage: { inputTokens: number; outputTokens: number }
): ToolTurn['toolCalls'][number] {
  const named = typeof id === 'string' && id && typeof name === 'string' && name;
  if (!named || !input || typeof input !== 'object' || Array.isArray(input)) {
    throw emptyResponse('anthropic', 'Claude returned an unreadable tool call', usage);
  }
  return { name, arguments: input as Record<string, unknown> };
}
