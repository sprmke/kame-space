/** Vendor names the server reports; keep in sync with `AiProvider` in `_shared/ai/providers.ts`. */
export type AiProviderName = 'gemini' | 'groq' | 'anthropic' | 'openai' | 'opencode_go';

export type AiProviderDisplay = AiProviderName | 'none';

export type AiKeyStatus = {
  providers: readonly AiProviderName[];
  /** A key is set on the connection test's own provider chain. */
  verifyReady: boolean;
};

type PlatformAiSecrets = {
  geminiApiKeyConfigured: boolean;
  groqApiKeyConfigured: boolean;
  aiProviders?: AiProviderName[];
  aiVerifyReady?: boolean;
};

export const AI_PROVIDER_LABEL: Record<AiProviderName, string> = {
  gemini: 'Gemini',
  groq: 'Groq',
  anthropic: 'Claude',
  openai: 'OpenAI',
  opencode_go: 'OpenCode Go',
};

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

/** Reads the server payload; an older server only sends the Gemini and Groq flags. */
export function resolveAiKeyStatus(secrets: PlatformAiSecrets | undefined): AiKeyStatus {
  if (!secrets) return { providers: [], verifyReady: false };
  return {
    providers:
      secrets.aiProviders ??
      DISPLAY_ORDER.filter(
        (name) =>
          (name === 'gemini' && secrets.geminiApiKeyConfigured) ||
          (name === 'groq' && secrets.groqApiKeyConfigured)
      ),
    verifyReady: secrets.aiVerifyReady ?? secrets.geminiApiKeyConfigured,
  };
}
