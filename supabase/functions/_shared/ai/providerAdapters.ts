/**
 * Request-shape adapters: turn the gateway's neutral request (system, user parts, JSON schema)
 * into each provider's wire format, and each provider's response back into text plus usage.
 * HTTP stays in llmTransport.ts; failover stays in chainRunner.ts.
 */

import { extractGeminiText, extractGeminiUsage } from '../aiGeminiKeys.ts';
import { geminiSchemaToJsonSchema, isStrictCompatible } from './jsonSchema.ts';
import { AiProviderError, type ChatCompletionProvider } from './llmTransport.ts';

export type LlmPart = { text: string } | { inlineData: { mimeType: string; data: string } };

export type NeutralRequest = {
  system: string;
  parts: LlmPart[];
  temperature: number;
  maxOutputTokens: number;
  thinkingBudget: number;
  /** Gemini responseSchema (OpenAPI subset); converted for the other providers. */
  jsonSchema?: Record<string, unknown>;
};

export type Completion = { text: string; inputTokens: number; outputTokens: number };

function emptyResponse(
  provider: AiProviderError['provider'],
  message: string,
  usage: Omit<Completion, 'text'>
): AiProviderError {
  const err = new AiProviderError(provider, 'empty_response', message);
  if (usage.inputTokens > 0 || usage.outputTokens > 0) err.usage = usage;
  return err;
}

/**
 * gemini-3.5-flash-lite takes `thinkingLevel`; `thinkingBudget` is deprecated there and 0 is a 400.
 * `low` is the lowest level Google calls capable of agentic tasks. Thinking counts toward the
 * output cap, so a higher level can cut a reply off: https://aistudio.google.com/docs/thinking
 */
export function geminiThinkingConfig(
  model: string,
  thinkingBudget: number
): { thinkingLevel: 'minimal' | 'low' } | { thinkingBudget: number } {
  if (!model.startsWith('gemini-3.5-flash-lite')) return { thinkingBudget };
  return { thinkingLevel: thinkingBudget === 0 ? 'minimal' : 'low' };
}

export function buildGeminiBody(req: NeutralRequest, model: string) {
  const generationConfig: Record<string, unknown> = {
    temperature: req.temperature,
    maxOutputTokens: req.maxOutputTokens,
    thinkingConfig: geminiThinkingConfig(model, req.thinkingBudget),
  };
  if (req.jsonSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseSchema = req.jsonSchema;
  }
  return {
    ...(req.system.trim() ? { systemInstruction: { parts: [{ text: req.system }] } } : {}),
    contents: [{ role: 'user', parts: req.parts }],
    generationConfig,
  };
}

export function parseGeminiResponse(json: unknown): Completion {
  const text = extractGeminiText(json);
  if (!text) throw new AiProviderError('gemini', 'empty_response', 'Gemini returned no text');
  return { text, ...extractGeminiUsage(json) };
}

function chatUserContent(parts: LlmPart[]) {
  if (!parts.some((p) => 'inlineData' in p)) {
    return parts.map((p) => ('text' in p ? p.text : '')).join('\n');
  }
  return parts.map((part) =>
    'text' in part
      ? { type: 'text', text: part.text }
      : {
          type: 'image_url',
          image_url: { url: `data:${part.inlineData.mimeType};base64,${part.inlineData.data}` },
        }
  );
}

/**
 * OpenAI-compatible chat body. Groq and OpenCode Go use JSON mode (`json_object`); OpenAI gets
 * the converted schema, strict when every field is required. OpenAI's GPT-5 models take
 * `max_completion_tokens` and only their default temperature; `reasoning_effort: 'none'` keeps
 * reasoning tokens from using up a small cap (gpt-5.4 rejects 'minimal').
 */
export function buildChatBody(
  provider: ChatCompletionProvider,
  model: string,
  req: NeutralRequest
) {
  const messages = [
    ...(req.system.trim() ? [{ role: 'system', content: req.system }] : []),
    { role: 'user', content: chatUserContent(req.parts) },
  ];
  if (provider === 'openai') {
    const schema = req.jsonSchema ? geminiSchemaToJsonSchema(req.jsonSchema, 'openai') : null;
    return {
      model,
      messages,
      max_completion_tokens: req.maxOutputTokens,
      ...(model.startsWith('gpt-5') ? { reasoning_effort: 'none' } : {}),
      ...(schema
        ? {
            response_format: {
              type: 'json_schema',
              json_schema: { name: 'response', schema, strict: isStrictCompatible(schema) },
            },
          }
        : {}),
    };
  }
  return {
    model,
    messages,
    temperature: req.temperature,
    max_tokens: req.maxOutputTokens,
    ...(req.jsonSchema ? { response_format: { type: 'json_object' } } : {}),
  };
}

const CHAT_LABEL: Record<ChatCompletionProvider, string> = {
  groq: 'Groq',
  openai: 'OpenAI',
  opencode_go: 'OpenCode Go',
};

export function parseChatResponse(provider: ChatCompletionProvider, json: unknown): Completion {
  const body = json as {
    choices?: Array<{ message?: { content?: string | null } }>;
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  const text = body.choices?.[0]?.message?.content?.trim();
  const usage = {
    inputTokens: Number(body.usage?.prompt_tokens ?? 0),
    outputTokens: Number(body.usage?.completion_tokens ?? 0),
  };
  if (!text) throw emptyResponse(provider, `${CHAT_LABEL[provider]} returned no text`, usage);
  return { text, ...usage };
}

/**
 * Anthropic Messages body. Claude Haiku 5.5 and Sonnet 5.5 reject a non-default temperature, so
 * none is sent. Thinking follows the feature's budget: off when it is 0 (Sonnet 5.5 turns it off
 * with `between_tools`, Haiku 5.5 with `disabled`), adaptive otherwise.
 */
export function buildAnthropicBody(model: string, req: NeutralRequest) {
  const content = req.parts.map((part) => {
    if ('text' in part) return { type: 'text', text: part.text };
    const source = {
      type: 'base64',
      media_type: part.inlineData.mimeType,
      data: part.inlineData.data,
    };
    return part.inlineData.mimeType === 'application/pdf'
      ? { type: 'document', source }
      : { type: 'image', source };
  });
  const thinkingOff = model.startsWith('claude-sonnet')
    ? { type: 'between_tools' }
    : { type: 'disabled' };
  return {
    model,
    max_tokens: req.maxOutputTokens,
    ...(req.system.trim() ? { system: req.system } : {}),
    messages: [{ role: 'user', content }],
    thinking: req.thinkingBudget > 0 ? { type: 'adaptive' } : thinkingOff,
    output_config: {
      effort: 'low',
      ...(req.jsonSchema
        ? {
            format: {
              type: 'json_schema',
              schema: geminiSchemaToJsonSchema(req.jsonSchema, 'anthropic'),
            },
          }
        : {}),
    },
  };
}

export function parseAnthropicResponse(json: unknown): Completion {
  const body = json as {
    content?: Array<{ type?: string; text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = (body.content ?? [])
    .filter((block) => block.type === 'text')
    .map((block) => block.text ?? '')
    .join('')
    .trim();
  const usage = {
    inputTokens: Number(body.usage?.input_tokens ?? 0),
    outputTokens: Number(body.usage?.output_tokens ?? 0),
  };
  if (!text) throw emptyResponse('anthropic', 'Claude returned no text', usage);
  return { text, ...usage };
}
