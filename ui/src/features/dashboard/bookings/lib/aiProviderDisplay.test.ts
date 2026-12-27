import { describe, expect, it } from 'vitest';

import { resolveAiProviderDisplay } from '@/features/dashboard/bookings/lib/aiProviderDisplay';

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

  it('is none without any configured provider or with an unknown name', () => {
    expect(resolveAiProviderDisplay([])).toBe('none');
    expect(resolveAiProviderDisplay(['mystery'])).toBe('none');
  });
});
