/** Own file: the shared service client keeps the first `fetch` it sees, so its stub must be first. */
import { assertEquals } from 'https://deno.land/std@0.208.0/assert/mod.ts';

import { resetBreakersForTests } from './chainRunner.ts';
import { generateText, type LlmRequest } from './llmClient.ts';

const ENV: Record<string, string | null> = {
  SUPABASE_URL: 'https://db.test',
  SUPABASE_SERVICE_ROLE_KEY: 'test',
  ANTHROPIC_API_KEY: 'empty',
  GEMINI_API_KEYS: 'free',
  OPENAI_API_KEY: null,
  GEMINI_API_KEY: null,
  GROQ_API_KEY: null,
};

const request: LlmRequest = {
  feature: 'import_column_map',
  prompt: { id: 'test_prompt', version: '2026-12-27.1' },
  system: 'Map columns.',
  user: 'Name, Date',
  billing: { organizationId: 'org-1', quotaChecked: true },
};

/** Breaker rows written while Claude is out of credit and Gemini answers. */
async function savedTrips(billing: LlmRequest['billing']): Promise<Record<string, unknown>[]> {
  const saved: Record<string, unknown>[] = [];
  const realFetch = globalThis.fetch;
  const before = Object.keys(ENV).map((key) => [key, Deno.env.get(key)] as const);
  for (const [key, value] of Object.entries(ENV)) {
    if (value === null) Deno.env.delete(key);
    else Deno.env.set(key, value);
  }
  resetBreakersForTests();
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.includes('system_health_probe_results')) saved.push(JSON.parse(String(init?.body)));
    if (url.startsWith('https://db.test')) return Promise.resolve(Response.json([]));
    return Promise.resolve(
      url.includes('anthropic')
        ? Response.json(
            { error: { type: 'billing_error', message: 'Your credit balance is too low' } },
            { status: 400 }
          )
        : Response.json({ candidates: [{ content: { parts: [{ text: '{}' }] } }] })
    );
  }) as typeof fetch;
  try {
    const result = await generateText({ ...request, billing });
    assertEquals([result.provider, result.fallbackUsed], ['gemini', true]);
    // The save does not hold up the answer, so give it a moment.
    for (let i = 0; i < 20 && saved.length === 0; i++) await new Promise((r) => setTimeout(r, 5));
    return saved;
  } finally {
    globalThis.fetch = realFetch;
    for (const [key, value] of before) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
  }
}

Deno.test('a provider out of credit is saved for the health page', async () => {
  const [row] = await savedTrips(request.billing);
  assertEquals(
    [row.probe_id, row.status, row.detail],
    ['ai_breaker.anthropic:claude-haiku-5-5:quota_exhausted', 'warn', 'quota_exhausted']
  );
});

Deno.test('calls with no organization (evals, probes) save nothing', async () => {
  assertEquals(await savedTrips({ organizationId: null }), []);
});
