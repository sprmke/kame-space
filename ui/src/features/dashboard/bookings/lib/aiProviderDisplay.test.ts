import { describe, expect, it } from 'vitest';

import {
  resolveAiKeyStatus,
  resolveAiProviderDisplay,
} from '@/features/dashboard/bookings/lib/aiProviderDisplay';

describe('resolveAiProviderDisplay', () => {
  it('reads a Claude-only setup as configured', () => {
    expect(resolveAiProviderDisplay(['anthropic'])).toBe('anthropic');
  });

  it('reads an OpenAI-only setup as configured', () => {
    expect(resolveAiProviderDisplay(['openai'])).toBe('openai');
  });

  it('keeps Gemini then Groq ahead of the newer providers', () => {
    expect(resolveAiProviderDisplay(['anthropic', 'groq', 'gemini'])).toBe('gemini');
    expect(resolveAiProviderDisplay(['openai', 'groq'])).toBe('groq');
  });

  it('is none without any configured provider', () => {
    expect(resolveAiProviderDisplay([])).toBe('none');
  });
});

describe('resolveAiKeyStatus', () => {
  const base = { geminiApiKeyConfigured: false, groqApiKeyConfigured: false };

  it('uses the provider list and verify flag when the server sends them', () => {
    expect(
      resolveAiKeyStatus({ ...base, aiProviders: ['anthropic'], aiVerifyReady: false })
    ).toEqual({ providers: ['anthropic'], verifyReady: false });
    expect(
      resolveAiKeyStatus({ ...base, aiProviders: ['anthropic'], aiVerifyReady: true })
    ).toEqual({ providers: ['anthropic'], verifyReady: true });
  });

  it('falls back to the Gemini and Groq flags for an older server', () => {
    expect(
      resolveAiKeyStatus({ geminiApiKeyConfigured: true, groqApiKeyConfigured: true })
    ).toEqual({ providers: ['gemini', 'groq'], verifyReady: true });
    expect(
      resolveAiKeyStatus({ geminiApiKeyConfigured: false, groqApiKeyConfigured: true })
    ).toEqual({ providers: ['groq'], verifyReady: false });
  });

  it('is empty without a payload', () => {
    expect(resolveAiKeyStatus(undefined)).toEqual({ providers: [], verifyReady: false });
  });
});
