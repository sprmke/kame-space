/**
 * Provider registry for the AI gateway. A provider without its key is skipped by every chain,
 * so a local setup with only the free GEMINI_API_KEYS behaves as before.
 *
 * `vendor` is the value written to usage events and cache rows: both Gemini key pools record
 * `gemini`, so existing rows, the super-admin views and the 24h health checks keep working.
 */

export const PROVIDER_IDS = [
  'anthropic',
  'openai',
  'opencode_go',
  'gemini_paid',
  'gemini_free',
  'groq',
] as const;

export type ProviderId = (typeof PROVIDER_IDS)[number];

export type AiProvider = 'gemini' | 'groq' | 'anthropic' | 'openai' | 'opencode_go';

const IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

type ProviderSpec = {
  vendor: AiProvider;
  keyEnv: string;
  /** Inline part MIME types the provider accepts; null = any (Gemini). */
  inputMimeTypes: ReadonlySet<string> | null;
  /** Whether guest personal data (IDs, receipts, messages) may be sent to it. */
  guestDataAllowed: boolean;
};

const PROVIDERS: Record<ProviderId, ProviderSpec> = {
  anthropic: {
    vendor: 'anthropic',
    keyEnv: 'ANTHROPIC_API_KEY',
    inputMimeTypes: new Set([...IMAGE_MIME_TYPES, 'application/pdf']),
    guestDataAllowed: true,
  },
  openai: {
    vendor: 'openai',
    keyEnv: 'OPENAI_API_KEY',
    inputMimeTypes: new Set(IMAGE_MIME_TYPES),
    guestDataAllowed: true,
  },
  // Routes to third-party model hosts with per-model retention: text only, never guest data.
  opencode_go: {
    vendor: 'opencode_go',
    keyEnv: 'OPENCODE_GO_API_KEY',
    inputMimeTypes: new Set(),
    guestDataAllowed: false,
  },
  gemini_paid: {
    vendor: 'gemini',
    keyEnv: 'GEMINI_API_KEY',
    inputMimeTypes: null,
    guestDataAllowed: true,
  },
  gemini_free: {
    vendor: 'gemini',
    keyEnv: 'GEMINI_API_KEYS',
    inputMimeTypes: null,
    guestDataAllowed: true,
  },
  groq: {
    vendor: 'groq',
    keyEnv: 'GROQ_API_KEY',
    inputMimeTypes: new Set(IMAGE_MIME_TYPES),
    guestDataAllowed: true,
  },
};

export function isProviderId(value: string): value is ProviderId {
  return (PROVIDER_IDS as readonly string[]).includes(value);
}

export function providerVendor(id: ProviderId): AiProvider {
  return PROVIDERS[id].vendor;
}

/** Keys for a provider; `GEMINI_API_KEYS` is a comma-separated pool rotated per request. */
export function providerKeys(id: ProviderId): string[] {
  const raw = Deno.env.get(PROVIDERS[id].keyEnv)?.trim() ?? '';
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

export function isProviderConfigured(id: ProviderId): boolean {
  return providerKeys(id).length > 0;
}

/** Vendors with at least one key set, in registry order. Names only, never key values. */
export function configuredAiProviders(): AiProvider[] {
  const vendors = PROVIDER_IDS.filter(isProviderConfigured).map(providerVendor);
  return [...new Set(vendors)];
}

export function acceptsMimeType(id: ProviderId, mimeType: string): boolean {
  const accepted = PROVIDERS[id].inputMimeTypes;
  return accepted === null || accepted.has(mimeType);
}

export function allowsGuestData(id: ProviderId): boolean {
  return PROVIDERS[id].guestDataAllowed;
}
