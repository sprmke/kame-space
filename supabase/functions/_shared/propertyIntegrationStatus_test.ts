import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { buildPlatformSecretsStatus } from './propertyIntegrationStatus.ts';

const ENV_KEYS = [
  'GEMINI_API_KEYS',
  'GEMINI_API_KEY',
  'GROQ_API_KEY',
  'ANTHROPIC_API_KEY',
  'OPENAI_API_KEY',
  'OPENCODE_GO_API_KEY',
] as const;

function withEnv(env: Record<string, string>, fn: () => void) {
  const saved = Object.fromEntries(ENV_KEYS.map((k) => [k, Deno.env.get(k)]));
  for (const k of ENV_KEYS) Deno.env.delete(k);
  for (const [k, v] of Object.entries(env)) Deno.env.set(k, v);
  try {
    fn();
  } finally {
    for (const k of ENV_KEYS) {
      const v = saved[k];
      if (v === undefined) Deno.env.delete(k);
      else Deno.env.set(k, v);
    }
  }
}

Deno.test('buildPlatformSecretsStatus - a Claude-only setup names anthropic', () => {
  withEnv({ ANTHROPIC_API_KEY: 'sk-ant-test' }, () => {
    assertEquals(buildPlatformSecretsStatus().aiProviders, ['anthropic']);
  });
});

Deno.test('buildPlatformSecretsStatus - lists every configured provider', () => {
  withEnv({ OPENAI_API_KEY: 'sk-test', GEMINI_API_KEYS: 'a,b', GROQ_API_KEY: 'gsk' }, () => {
    assertEquals(buildPlatformSecretsStatus().aiProviders, ['openai', 'gemini', 'groq']);
  });
});

Deno.test('buildPlatformSecretsStatus - no keys means no providers', () => {
  withEnv({}, () => {
    assertEquals(buildPlatformSecretsStatus().aiProviders, []);
  });
});
