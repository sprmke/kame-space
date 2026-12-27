export type AiProviderName = 'gemini' | 'groq' | 'anthropic' | 'openai' | 'opencode_go';

export type AiProviderDisplay = AiProviderName | 'none';

const DISPLAY_ORDER: readonly AiProviderName[] = [
  'gemini',
  'groq',
  'anthropic',
  'openai',
  'opencode_go',
];

/** The provider whose mark the AI card shows: the first configured one, Gemini and Groq first. */
export function resolveAiProviderDisplay(configured: readonly AiProviderName[]): AiProviderDisplay {
  return DISPLAY_ORDER.find((name) => configured.includes(name)) ?? 'none';
}
