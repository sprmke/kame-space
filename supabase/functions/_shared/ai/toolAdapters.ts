/**
 * Tool-calling wire formats for Claude (Messages `tool_use`) and OpenAI-compatible chat
 * (`tool_calls`, also Groq). The tool loop keeps its history in Gemini's shape; each round is
 * translated here, so a turn can move between providers without the callers knowing.
 *
 * Gemini function calls carry no id, so ids are rebuilt by position on every round: the n-th
 * call of a model turn pairs with the response of the same name in the next user turn. A turn
 * Claude wrote keeps its own message and ids (`claudeTurns`).
 */

import { toolParametersToJsonSchema } from './jsonSchema.ts';
import type { AiProviderError, ChatCompletionProvider } from './llmTransport.ts';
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

type BlockOf<K extends Block['kind']> = Extract<Block, { kind: K }>;

function ofKind<K extends Block['kind']>(blocks: Block[], ...kinds: K[]): BlockOf<K>[] {
  return blocks.filter((block): block is BlockOf<K> => (kinds as string[]).includes(block.kind));
}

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

/** What a Claude or OpenAI-compatible answer says it used, also when the rest cannot be read. */
export function answerUsage(json: unknown): { inputTokens: number; outputTokens: number } {
  const usage = (json as { usage?: Record<string, unknown> } | null)?.usage;
  const count = (...names: string[]) =>
    Number(names.map((n) => usage?.[n]).find(Boolean) ?? 0) || 0;
  return {
    inputTokens: count('input_tokens', 'prompt_tokens'),
    outputTokens: count('output_tokens', 'completion_tokens'),
  };
}

export function parseAnthropicToolResponse(json: unknown): ToolTurn {
  const body = json as {
    content?: ClaudeBlock[];
    stop_reason?: string;
  };
  const usage = answerUsage(json);
  if (body.stop_reason === 'refusal') {
    throw emptyResponse('anthropic', 'Claude declined the prompt', usage, 'refused');
  }
  const cutOff =
    body.stop_reason === 'max_tokens' || body.stop_reason === 'model_context_window_exceeded';
  if (cutOff) {
    throw emptyResponse('anthropic', 'Claude was cut off before it finished', usage);
  }
  const blocks = body.content ?? [];
  const text =
    blocks
      .filter((block) => block.type === 'text')
      .map((block) => block.text ?? '')
      .join('')
      .trim() || null;
  const toolCalls = blocks
    .filter((block) => block.type === 'tool_use')
    .map((block) =>
      toolCall(
        'anthropic',
        typeof block.id === 'string' && block.id && block.name,
        block.input,
        usage
      )
    );
  if (!text && toolCalls.length === 0) {
    throw emptyResponse('anthropic', 'Claude returned no text or tool call', usage);
  }
  const modelParts = modelPartsFrom(text, toolCalls);
  claudeTurns.set(modelParts, blocks);
  return { toolCalls, text, modelParts, ...usage };
}

function chatContent(blocks: BlockOf<'text' | 'media'>[]) {
  if (!blocks.some((block) => block.kind === 'media')) {
    return ofKind(blocks, 'text')
      .map((block) => block.text)
      .join('\n');
  }
  return blocks.map((block) =>
    block.kind === 'media'
      ? {
          type: 'image_url',
          image_url: { url: `data:${block.mimeType};base64,${block.data}` },
        }
      : { type: 'text', text: block.text }
  );
}

type ChatToolBody = {
  model: string;
  messages: Record<string, unknown>[];
  tools?: unknown[];
  tool_choice?: string;
  max_completion_tokens?: number;
  reasoning_effort?: string;
  temperature?: number;
  max_tokens?: number;
};

/**
 * OpenAI-compatible chat body with `tools`. Tool results become `tool` messages right after the
 * assistant turn that called them. Same sampling rules as text calls (providerAdapters.ts).
 */
export function buildChatToolBody(
  provider: ChatCompletionProvider,
  model: string,
  req: ToolTurnRequest
): ChatToolBody {
  const messages: Record<string, unknown>[] = req.system.trim()
    ? [{ role: 'system', content: req.system }]
    : [];
  for (const message of toMessages(req.history)) {
    const results = ofKind(message.blocks, 'result');
    const calls = ofKind(message.blocks, 'call');
    const rest = ofKind(message.blocks, 'text', 'media');
    if (message.role === 'assistant') {
      const text = ofKind(rest, 'text')
        .map((block) => block.text)
        .join('\n');
      messages.push({
        role: 'assistant',
        content: text || null,
        ...(calls.length > 0
          ? {
              tool_calls: calls.map((call) => ({
                id: call.id,
                type: 'function',
                function: {
                  name: call.name,
                  arguments: JSON.stringify(call.args),
                },
              })),
            }
          : {}),
      });
      continue;
    }
    for (const result of results) {
      messages.push({
        role: 'tool',
        tool_call_id: result.id,
        content: JSON.stringify(result.response),
      });
    }
    if (rest.length > 0) {
      messages.push({ role: 'user', content: chatContent(rest) });
    }
  }
  const tools =
    req.tools.length > 0
      ? {
          tools: req.tools.map((tool) => ({
            type: 'function',
            function: {
              name: tool.name,
              description: tool.description,
              parameters: toolParametersToJsonSchema(tool.parameters),
            },
          })),
          tool_choice: req.toolMode === 'any' ? 'required' : req.toolMode,
        }
      : {};
  if (provider === 'openai') {
    return {
      model,
      messages,
      ...tools,
      max_completion_tokens: req.maxOutputTokens,
      ...(model.startsWith('gpt-5') ? { reasoning_effort: 'none' } : {}),
    };
  }
  return {
    model,
    messages,
    ...tools,
    temperature: req.temperature,
    max_tokens: req.maxOutputTokens,
  };
}

/** The call's arguments, or null when they are not a JSON object (missing, cut off or malformed). */
function parseArguments(raw: unknown): Record<string, unknown> | null {
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/** One proposed call. Without a name or readable arguments nothing of the round may run. */
function toolCall(
  provider: AiProviderError['provider'],
  name: unknown,
  rawArguments: unknown,
  usage: { inputTokens: number; outputTokens: number }
): ToolTurn['toolCalls'][number] {
  const args = parseArguments(rawArguments);
  if (typeof name !== 'string' || !name || !args) {
    throw emptyResponse(provider, `${provider} returned an unreadable tool call`, usage);
  }
  return { name, arguments: args };
}

export function parseChatToolResponse(provider: ChatCompletionProvider, json: unknown): ToolTurn {
  const body = json as {
    choices?: Array<{
      finish_reason?: string;
      message?: {
        content?: string | null;
        refusal?: string | null;
        tool_calls?: Array<{ function?: { name?: string; arguments?: unknown } }>;
      };
    }>;
  };
  const message = body.choices?.[0]?.message;
  const usage = answerUsage(json);
  const finish = body.choices?.[0]?.finish_reason;
  if (finish === 'content_filter' || message?.refusal) {
    throw emptyResponse(provider, `${provider} declined the prompt`, usage, 'refused');
  }
  if (finish === 'length') {
    throw emptyResponse(provider, `${provider} was cut off before it finished`, usage);
  }
  const text = message?.content?.trim() || null;
  const toolCalls = (message?.tool_calls ?? []).map(({ function: fn }) =>
    toolCall(provider, fn?.name, fn?.arguments, usage)
  );
  if (!text && toolCalls.length === 0) {
    throw emptyResponse(provider, `${provider} returned no text or tool call`, usage);
  }
  return { toolCalls, text, modelParts: modelPartsFrom(text, toolCalls), ...usage };
}
